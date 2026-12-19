package com.paymentsplatform.server.transfer;

import com.paymentsplatform.server.account.Account;
import com.paymentsplatform.server.account.Account.SystemType;
import com.paymentsplatform.server.account.AccountRepository;
import com.paymentsplatform.server.auth.UserRepository;
import com.paymentsplatform.server.idempotency.IdempotencyService;
import com.paymentsplatform.server.ledger.LedgerService;
import com.paymentsplatform.server.ledger.Posting;
import com.paymentsplatform.server.ledger.TransactionType;
import com.paymentsplatform.server.ratelimit.RateLimiter;
import com.paymentsplatform.server.transfer.TransferDto.AddMoneyRequest;
import com.paymentsplatform.server.transfer.TransferDto.AddMoneyResponse;
import com.paymentsplatform.server.transfer.TransferDto.RecipientResponse;
import com.paymentsplatform.server.transfer.TransferDto.SendMoneyRequest;
import com.paymentsplatform.server.transfer.TransferDto.TransferResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

@Service
public class TransferService {

    private static final long MIN_AMOUNT_PAISE = 100;

    private final AccountRepository accounts;
    private final UserRepository users;
    private final LedgerService ledger;
    private final IdempotencyService idempotency;
    private final RateLimiter rateLimiter;

    public TransferService(AccountRepository accounts, UserRepository users, LedgerService ledger, IdempotencyService idempotency, RateLimiter rateLimiter) {
        this.accounts = accounts;
        this.users = users;
        this.ledger = ledger;
        this.idempotency = idempotency;
        this.rateLimiter = rateLimiter;
    }

    @Transactional
    public AddMoneyResponse addMoney(Long userId, String idempotencyKey, AddMoneyRequest request) {
        checkMinimum(request.amountPaise());

        String owner = "user:" + userId;
        Optional<AddMoneyResponse> saved = idempotency.claim(owner, idempotencyKey, "add-money:" + request.amountPaise(), AddMoneyResponse.class);
        if (saved.isPresent()) return saved.get();

        Account wallet = findCustomerWallet(userId);
        Long topUpAccountId = accounts.findSystemAccountId(SystemType.TOP_UP);

        List<Posting> postings = List.of(new Posting(topUpAccountId, -request.amountPaise()), new Posting(wallet.id(), request.amountPaise()));
        Long transactionId = ledger.post(TransactionType.TOP_UP, postings);

        AddMoneyResponse response = new AddMoneyResponse(transactionId, request.amountPaise());
        idempotency.saveResponse(owner, idempotencyKey, response);
        return response;
    }

    // The PIN is checked before this runs, and is left out of the idempotency fingerprint
    @Transactional
    public TransferResponse send(Long userId, String idempotencyKey, SendMoneyRequest request) {
        checkMinimum(request.amountPaise());

        String owner = "user:" + userId;
        Optional<TransferResponse> saved = idempotency.claim(owner, idempotencyKey, "send:" + request.toUpiId() + ":" + request.amountPaise(), TransferResponse.class);
        if (saved.isPresent()) return saved.get();

        Account from = findCustomerWallet(userId);
        Account to = findRecipientWallet(from, request.toUpiId());

        List<Posting> postings = List.of(new Posting(from.id(), -request.amountPaise()), new Posting(to.id(), request.amountPaise()));
        Long transactionId = ledger.post(TransactionType.TRANSFER, postings);

        TransferResponse response = new TransferResponse(transactionId, to.upiId(), request.amountPaise());
        idempotency.saveResponse(owner, idempotencyKey, response);
        return response;
    }

    // Shows who a UPI ID belongs to before you send, under the same rules as send()
    public RecipientResponse findRecipient(Long userId, String upiId) {
        rateLimiter.checkRecipientLookup(userId);
        Account to = findRecipientWallet(findCustomerWallet(userId), upiId.strip().toLowerCase());
        String name = users.findById(to.userId()).orElseThrow().name();
        return new RecipientResponse(to.upiId(), name);
    }

    private Account findRecipientWallet(Account from, String upiId) {
        Account to = accounts.findWalletByUpiId(upiId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No wallet has the UPI ID " + upiId));
        if (to.id().equals(from.id())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You can't send money to yourself");
        if (to.merchantId() != null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Shops are paid through the requests they send you, not by transfer");
        return to;
    }

    // @Valid only runs in the controller, so callers that skip it are checked here too
    private void checkMinimum(long amountPaise) {
        if (amountPaise < MIN_AMOUNT_PAISE) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Amount must be at least ₹1");
    }

    private Account findCustomerWallet(Long userId) {
        return accounts.findByUserId(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Only customers can do this"));
    }
}
