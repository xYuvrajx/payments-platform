package com.paymentsplatform.server.payment;

import com.paymentsplatform.server.account.Account;
import com.paymentsplatform.server.account.Account.SystemType;
import com.paymentsplatform.server.account.AccountRepository;
import com.paymentsplatform.server.idempotency.IdempotencyService;
import com.paymentsplatform.server.ledger.LedgerService;
import com.paymentsplatform.server.ledger.Posting;
import com.paymentsplatform.server.ledger.TransactionType;
import com.paymentsplatform.server.merchant.Merchant;
import com.paymentsplatform.server.merchant.MerchantRepository;
import com.paymentsplatform.server.outbox.OutboxWriter;
import com.paymentsplatform.server.payment.PaymentDto.CreatePaymentRequest;
import com.paymentsplatform.server.payment.PaymentDto.PayPageResponse;
import com.paymentsplatform.server.payment.PaymentDto.PaymentEventData;
import com.paymentsplatform.server.payment.PaymentDto.PaymentRequestResponse;
import com.paymentsplatform.server.payment.PaymentDto.RefundResponse;
import com.paymentsplatform.server.payment.PaymentRequest.Status;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Service
public class PaymentService {

    // 2% in basis points; the fee is rounded half-up to whole paise
    private static final long FEE_BASIS_POINTS = 200;

    private final PaymentRequestRepository payments;
    private final AccountRepository accounts;
    private final MerchantRepository merchants;
    private final LedgerService ledger;
    private final IdempotencyService idempotency;
    private final OutboxWriter outbox;

    public PaymentService(PaymentRequestRepository payments, AccountRepository accounts, MerchantRepository merchants, LedgerService ledger, IdempotencyService idempotency, OutboxWriter outbox) {
        this.payments = payments;
        this.accounts = accounts;
        this.merchants = merchants;
        this.ledger = ledger;
        this.idempotency = idempotency;
        this.outbox = outbox;
    }

    @Transactional
    public PaymentRequestResponse create(Long merchantId, String idempotencyKey, CreatePaymentRequest request) {
        String owner = "merchant:" + merchantId;
        String fingerprint = "create:" + request.customerUpiId() + ":" + request.amountPaise() + ":" + request.orderRef() + ":" + request.expiresInMinutes();
        Optional<PaymentRequestResponse> saved = idempotency.claim(owner, idempotencyKey, fingerprint, PaymentRequestResponse.class);
        if (saved.isPresent()) return saved.get();

        Long customerAccountId = null;
        if (request.customerUpiId() != null) {
            Account customer = accounts.findWalletByUpiId(request.customerUpiId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No wallet has the UPI ID " + request.customerUpiId()));
            if (customer.userId() == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment requests can only go to customers");
            customerAccountId = customer.id();
        }

        Long id = payments.create(merchantId, customerAccountId, request.orderRef(), request.amountPaise(), request.expiresInMinutes());

        PaymentRequestResponse response = toResponse(payments.findById(id).orElseThrow());
        idempotency.saveResponse(owner, idempotencyKey, response);
        return response;
    }

    public PaymentRequestResponse find(Long merchantId, Long paymentRequestId) {
        PaymentRequest request = findForMerchant(merchantId, paymentRequestId);

        return toResponse(request);
    }

    public List<PaymentRequestResponse> listForMerchant(Long merchantId) {
        return payments.findByMerchantId(merchantId).stream().map(this::toResponse).toList();
    }

    public List<PaymentRequestResponse> listPendingForCustomer(Long userId) {
        Account customer = findCustomerWallet(userId);

        return payments.findPendingForCustomer(customer.id()).stream().map(this::toResponse).toList();
    }

    public PayPageResponse findForPayPage(Long userId, String token) {
        Account customer = findCustomerWallet(userId);
        PaymentRequest request = findVisible(token, customer.id());

        return new PayPageResponse(request.token(), request.merchantName(), request.merchantUpiId(), request.orderRef(), request.amountPaise(),
                request.status(), request.expiresAt(), request.customerAccountId() != null);
    }

    @Transactional
    public PaymentRequestResponse approveByToken(Long userId, String token, String idempotencyKey) {
        Account customer = findCustomerWallet(userId);
        PaymentRequest request = findVisible(token, customer.id());

        return approve(userId, request.id(), idempotencyKey);
    }

    @Transactional
    public PaymentRequestResponse declineByToken(Long userId, String token) {
        Account customer = findCustomerWallet(userId);
        PaymentRequest request = findVisible(token, customer.id());
        if (request.customerAccountId() == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "A payment link can't be declined; it expires if nobody pays it");

        return decline(userId, request.id());
    }

    // The PIN is checked before this runs, and is left out of the idempotency fingerprint
    @Transactional
    public PaymentRequestResponse approve(Long userId, Long paymentRequestId, String idempotencyKey) {
        String owner = "user:" + userId;
        Optional<PaymentRequestResponse> saved = idempotency.claim(owner, idempotencyKey, "approve:" + paymentRequestId, PaymentRequestResponse.class);
        if (saved.isPresent()) return saved.get();

        Account customer = findCustomerWallet(userId);
        boolean claimed = payments.claimForApproval(paymentRequestId, customer.id());
        if (!claimed) throw notPending(paymentRequestId, customer.id());

        PaymentRequest request = payments.findById(paymentRequestId).orElseThrow();
        Long merchantAccountId = accounts.findByMerchantId(request.merchantId()).orElseThrow().id();
        Long platformAccountId = accounts.findSystemAccountId(SystemType.PLATFORM_FEE);
        long fee = fee(request.amountPaise());

        List<Posting> postings = List.of(
                new Posting(customer.id(), -request.amountPaise()),
                new Posting(merchantAccountId, request.amountPaise() - fee),
                new Posting(platformAccountId, fee));
        Long transactionId = ledger.post(TransactionType.PAYMENT, postings);
        payments.setTransaction(paymentRequestId, transactionId);

        PaymentRequest approved = payments.findById(paymentRequestId).orElseThrow();
        outbox.write(approved.merchantId(), "payment.approved", eventData(approved));

        PaymentRequestResponse response = toResponse(approved);
        idempotency.saveResponse(owner, idempotencyKey, response);
        return response;
    }

    @Transactional
    public PaymentRequestResponse decline(Long userId, Long paymentRequestId) {
        Account customer = findCustomerWallet(userId);

        boolean claimed = payments.claimForDecline(paymentRequestId, customer.id());
        if (!claimed) throw notPending(paymentRequestId, customer.id());

        PaymentRequest declined = payments.findById(paymentRequestId).orElseThrow();
        outbox.write(declined.merchantId(), "payment.declined", eventData(declined));
        return toResponse(declined);
    }

    @Transactional
    public void expireOverdue() {
        for (PaymentRequest expired : payments.expireOverdue()) {
            outbox.write(expired.merchantId(), "payment.expired", eventData(expired));
        }
    }

    // The platform keeps its fee: a refund moves only the refunded amount from the merchant back to the customer
    @Transactional
    public RefundResponse refund(Long merchantId, Long paymentRequestId, String idempotencyKey, long amountPaise) {
        String owner = "merchant:" + merchantId;
        Optional<RefundResponse> saved = idempotency.claim(owner, idempotencyKey, "refund:" + paymentRequestId + ":" + amountPaise, RefundResponse.class);
        if (saved.isPresent()) return saved.get();

        boolean added = payments.addRefund(paymentRequestId, merchantId, amountPaise);
        PaymentRequest request = findForMerchant(merchantId, paymentRequestId);
        if (!added && request.status() != Status.APPROVED) throw new ResponseStatusException(HttpStatus.CONFLICT, "Only approved payments can be refunded; this one is " + request.status().name().toLowerCase());
        if (!added) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, "Only " + rupees(request.amountPaise() - request.refundedPaise()) + " of this payment can still be refunded");

        Long merchantAccountId = accounts.findByMerchantId(merchantId).orElseThrow().id();
        List<Posting> postings = List.of(new Posting(merchantAccountId, -amountPaise), new Posting(request.customerAccountId(), amountPaise));
        Long transactionId = ledger.postRefund(request.transactionId(), postings);
        outbox.write(merchantId, "payment.refunded", eventData(request));

        RefundResponse response = new RefundResponse(paymentRequestId, transactionId, amountPaise, request.refundedPaise(), request.status());
        idempotency.saveResponse(owner, idempotencyKey, response);
        return response;
    }

    public Long merchantIdOf(Long userId) {
        Merchant merchant = merchants.findByOwnerUserId(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Only merchant accounts can do this"));
        return merchant.id();
    }

    // For messages people read in the dashboard, like ₹1,00,000.00
    private static String rupees(long paise) {
        return NumberFormat.getCurrencyInstance(Locale.of("en", "IN")).format(BigDecimal.valueOf(paise, 2));
    }

    static long fee(long amountPaise) {
        return (amountPaise * FEE_BASIS_POINTS + 5_000) / 10_000;
    }

    private PaymentRequest findForMerchant(Long merchantId, Long paymentRequestId) {
        PaymentRequest request = payments.findById(paymentRequestId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment request not found"));
        if (!request.merchantId().equals(merchantId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment request not found");
        return request;
    }

    // A request sent to one customer is theirs alone; a payment link is open to anyone with its token until someone pays it
    private PaymentRequest findVisible(String token, Long customerAccountId) {
        PaymentRequest request = payments.findByToken(token).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment request not found"));
        if (!visibleTo(request, customerAccountId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment request not found");
        return request;
    }

    private static boolean visibleTo(PaymentRequest request, Long customerAccountId) {
        return request.customerAccountId() == null || request.customerAccountId().equals(customerAccountId);
    }

    private Account findCustomerWallet(Long userId) {
        return accounts.findByUserId(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Only customers can do this"));
    }

    // Explains why the conditional UPDATE changed nothing
    private ResponseStatusException notPending(Long paymentRequestId, Long customerAccountId) {
        Optional<PaymentRequest> found = payments.findById(paymentRequestId);
        boolean visible = found.isPresent() && visibleTo(found.get(), customerAccountId);
        if (!visible) return new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment request not found");

        PaymentRequest request = found.get();
        boolean expired = request.status() == Status.EXPIRED || (request.status() == Status.PENDING && !request.expiresAt().isAfter(Instant.now()));
        if (expired) return new ResponseStatusException(HttpStatus.CONFLICT, "This payment request has expired");
        return new ResponseStatusException(HttpStatus.CONFLICT, "This payment request is already " + request.status().name().toLowerCase());
    }

    private PaymentEventData eventData(PaymentRequest request) {
        return new PaymentEventData(request.id(), request.orderRef(), request.amountPaise(), request.refundedPaise(), request.status());
    }

    private PaymentRequestResponse toResponse(PaymentRequest request) {
        return new PaymentRequestResponse(request.id(), request.token(), request.merchantName(), request.customerUpiId(), request.orderRef(), request.amountPaise(),
                request.status(), request.expiresAt(), request.refundedPaise(), request.createdAt());
    }
}
