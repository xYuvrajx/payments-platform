package com.paymentsplatform.server;

import com.paymentsplatform.server.account.Account.SystemType;
import com.paymentsplatform.server.account.AccountRepository;
import com.paymentsplatform.server.auth.User.Role;
import com.paymentsplatform.server.auth.UserRepository;
import com.paymentsplatform.server.ledger.LedgerRepository;
import com.paymentsplatform.server.ledger.PassbookEntry;
import com.paymentsplatform.server.ledger.Posting;
import com.paymentsplatform.server.ledger.TransactionType;
import com.paymentsplatform.server.merchant.MerchantRepository;
import com.paymentsplatform.server.payment.PaymentDto.CreatePaymentRequest;
import com.paymentsplatform.server.payment.PaymentRequest;
import com.paymentsplatform.server.payment.PaymentRequest.Status;
import com.paymentsplatform.server.payment.PaymentRequestRepository;
import com.paymentsplatform.server.payment.PaymentService;
import com.paymentsplatform.server.transfer.TransferDto.AddMoneyRequest;
import com.paymentsplatform.server.transfer.TransferService;
import com.paymentsplatform.server.webhook.DeliveryRepository;
import com.paymentsplatform.server.webhook.WebhookDelivery;
import com.paymentsplatform.server.webhook.WebhookService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(properties = "jwt.secret=test-only-signing-key-for-context-loads")
@Import(TestcontainersConfig.class)
class PaymentServiceTests {

    @Autowired PaymentService payments;
    @Autowired LedgerRepository ledger;
    @Autowired PaymentRequestRepository requests;
    @Autowired TransferService transfers;
    @Autowired UserRepository users;
    @Autowired MerchantRepository merchants;
    @Autowired DeliveryRepository deliveries;
    @Autowired WebhookService webhooks;
    @Autowired AccountRepository accounts;
    @Autowired JdbcClient jdbc;

    private Long userId;
    private Long merchantId;
    private Long ownerId;
    private Long customerWallet;
    private Long merchantWallet;
    private Long requestId;
    private String upiId;

    @BeforeEach
    void setUp() {
        String handle = "buyer" + UUID.randomUUID().toString().substring(0, 8);
        upiId = handle + "@pay";
        userId = users.create(handle + "@example.com", "unused", handle, Role.CUSTOMER, "unused");
        accounts.createForUser(userId, upiId);
        customerWallet = accounts.findByUserId(userId).orElseThrow().id();
        transfers.addMoney(userId, "deposit", new AddMoneyRequest(100_000));

        String shop = "shop" + userId;
        ownerId = users.create(shop + "@example.com", "unused", shop, Role.MERCHANT, null);
        merchantId = merchants.create(ownerId, shop, "unused");
        accounts.createForMerchant(merchantId, shop + "@pay");
        merchantWallet = accounts.findByMerchantId(merchantId).orElseThrow().id();

        requestId = createRequest("order");
        assertThat(request().status()).isEqualTo(Status.PENDING);
    }

    @Test
    void passbookShowsBalancesAndMerchant() {
        payments.approve(userId, requestId, "approve");
        payments.refund(merchantId, requestId, "partial", 2_000);

        var entries = ledger.findPassbook(customerWallet, 50);
        assertThat(entries).extracting(PassbookEntry::type)
                .containsExactly(TransactionType.REFUND, TransactionType.PAYMENT, TransactionType.TOP_UP);
        assertThat(entries).extracting(PassbookEntry::amountPaise).containsExactly(2_000L, -10_000L, 100_000L);
        assertThat(entries).extracting(PassbookEntry::balanceAfter).containsExactly(92_000L, 90_000L, 100_000L);
        String shop = "shop" + userId + "@pay";
        assertThat(entries).extracting(PassbookEntry::counterpartyUpiId).containsExactly(shop, shop, null);
        assertThat(entries).extracting(PassbookEntry::orderRef).containsExactly("order", "order", null);
        assertThat(ledger.findPassbook(customerWallet, 1)).containsExactly(entries.getFirst());
    }

    @Test
    void databaseRejectsBelowOneRupee() {
        assertThrows(DataIntegrityViolationException.class,
                () -> requests.create(merchantId, customerWallet, "below-minimum", 99, 10));

        Long id = requests.create(merchantId, customerWallet, "minimum", 100, 10);
        assertThat(requests.findById(id).orElseThrow().amountPaise()).isEqualTo(100);
    }

    @Test
    void approvalOrExpiryNotBoth() throws Exception {
        var results = race(() -> payments.approve(userId, requestId, "approve"), () -> {
            backdate();
            payments.expireOverdue();
        });

        assertThat(results.getLast()).isEqualTo(200);
        if (results.getFirst() == 409) {
            assertExpired();
        } else {
            assertThat(results.getFirst()).isEqualTo(200);
            assertPaidOnce();
        }
    }

    @Test
    void overdueApprovalRejected() {
        backdate();
        assertThat(status(() -> payments.approve(userId, requestId, "approve"))).isEqualTo(409);
        payments.expireOverdue();
        assertExpired();
    }

    @Test
    @Transactional
    void duplicateEventCreatesOneDelivery() {
        payments.decline(userId, requestId);
        assertThat(eventTypes()).containsExactly("payment.declined");
        Long eventId = jdbc.sql("SELECT id FROM outbox_events WHERE merchant_id = ?")
                .param(merchantId).query(Long.class).single();

        deliveries.createIfWebhookSet(eventId, merchantId);
        assertThat(deliveries.findByMerchantId(merchantId)).isEmpty();

        merchants.setWebhookUrl(merchantId, "https://shop.example/webhook");
        deliveries.createIfWebhookSet(eventId, merchantId);
        deliveries.createIfWebhookSet(eventId, merchantId);
        assertThat(deliveries.findByMerchantId(merchantId)).singleElement()
                .satisfies(delivery -> {
                    assertThat(delivery.eventId()).isEqualTo(eventId);
                    assertThat(delivery.paymentRequestId()).isEqualTo(requestId);
                    assertThat(delivery.orderRef()).isEqualTo("order");
                    assertThat(delivery.amountPaise()).isEqualTo(10_000L);
                });
    }

    @Test
    @Transactional
    void replayResetsOwnDeadDeliveries() {
        Long otherOwner = users.create("other" + userId + "@example.com", "unused", "Other", Role.MERCHANT, null);
        Long otherMerchant = merchants.create(otherOwner, "Other", "unused");
        addDelivery(otherMerchant, "DEAD");
        addDelivery(merchantId, "PENDING");
        addDelivery(merchantId, "DELIVERED");
        var otherDeliveries = deliveries.findByMerchantId(otherMerchant);
        var unchanged = webhooks.deliveries(ownerId);
        addDelivery(merchantId, "DEAD");
        addDelivery(merchantId, "DEAD");

        assertThat(webhooks.replayFailed(ownerId)).isEqualTo(2);
        assertThat(webhooks.replayFailed(ownerId)).isZero();
        assertThat(deliveries.findByMerchantId(otherMerchant)).isEqualTo(otherDeliveries);
        var history = webhooks.deliveries(ownerId);
        assertThat(history).hasSize(4).containsAll(unchanged);
        assertThat(history.subList(0, 2)).allSatisfy(delivery -> {
            assertThat(delivery.status()).isEqualTo(WebhookDelivery.Status.PENDING);
            assertThat(delivery.attempts()).isZero();
            assertThat(delivery.lastError()).isNull();
            assertThat(delivery.nextAttemptAt()).isEqualTo(delivery.createdAt());
        });
    }

    private void addDelivery(Long merchant, String status) {
        Long eventId = jdbc.sql("INSERT INTO outbox_events (merchant_id, type, payload) VALUES (?, 'payment.approved', '{}') RETURNING id")
                .param(merchant).query(Long.class).single();
        jdbc.sql("""
                INSERT INTO webhook_deliveries (event_id, merchant_id, status, attempts, last_error, next_attempt_at)
                VALUES (?, ?, ?, 8, 'Timeout', now() + interval '1 hour')
                """).params(eventId, merchant, status).update();
    }

    @Test
    void concurrentApprovalsPayOnce() throws Exception {
        var results = race(() -> payments.approve(userId, requestId, "first"),
                () -> payments.approve(userId, requestId, "second"));

        assertThat(results).containsExactlyInAnyOrder(200, 409);
        assertPaidOnce();
    }

    @Test
    void refundsCappedAtPayment() throws Exception {
        payments.approve(userId, requestId, "approve");
        Long original = request().transactionId();
        // merchant balance covers both refunds
        payments.approve(userId, createRequest("second-order"), "second-approval");

        var results = race(() -> payments.refund(merchantId, requestId, "first", 6_000),
                () -> payments.refund(merchantId, requestId, "second", 6_000));

        assertThat(results).containsExactlyInAnyOrder(200, 422);
        assertThat(request().status()).isEqualTo(Status.APPROVED);
        assertThat(request().refundedPaise()).isEqualTo(6_000);
        assertBalances(86_000, 13_600);
        Long partial = refunds(original).getFirst();
        assertThat(refunds(original)).containsExactly(partial);
        assertThat(entries(partial)).containsExactlyInAnyOrder(new Posting(merchantWallet, -6_000), new Posting(customerWallet, 6_000));

        var rest = payments.refund(merchantId, requestId, "rest", 4_000);
        assertThat(status(() -> payments.refund(merchantId, requestId, "extra", 1))).isEqualTo(409);
        assertThat(request().status()).isEqualTo(Status.REFUNDED);
        assertThat(request().refundedPaise()).isEqualTo(10_000);
        assertThat(refunds(original)).containsExactlyInAnyOrder(partial, rest.transactionId());
        assertThat(entries(rest.transactionId())).containsExactlyInAnyOrder(new Posting(merchantWallet, -4_000), new Posting(customerWallet, 4_000));
        assertBalances(90_000, 9_600);
        assertThat(eventTypes()).containsExactly("payment.approved", "payment.approved",
                "payment.refunded", "payment.refunded");
    }

    @Test
    void lowBalanceBlocksRefund() {
        payments.approve(userId, requestId, "approve");

        assertThat(status(() -> payments.refund(merchantId, requestId, "full", 10_000))).isEqualTo(422);
        assertThat(request().refundedPaise()).isZero();
        assertThat(refunds(request().transactionId())).isEmpty();
        assertPaidOnce();
    }

    @Test
    void linkStaysOpenUntilPaid() {
        var link = payments.create(merchantId, "link", new CreatePaymentRequest(null, 10_000, "shared", 10));
        Long other = anotherCustomer();

        assertThat(payments.findForPayPage(other, link.token()).forYou()).isFalse();
        assertThat(status(() -> payments.declineByToken(other, link.token()))).isEqualTo(409);
        assertThat(status(() -> payments.approveByToken(other, link.token(), "empty"))).isEqualTo(422);
        assertThat(requests.findById(link.id()).orElseThrow().customerAccountId()).isNull();
        assertThat(eventTypes()).isEmpty();

        var paid = payments.approveByToken(userId, link.token(), "pay");
        assertThat(payments.approveByToken(userId, link.token(), "pay")).isEqualTo(paid);
        assertThat(paid.customerUpiId()).isEqualTo(upiId);
        assertThat(eventTypes()).containsExactly("payment.approved");
        assertBalances(90_000, 9_800);
    }

    @Test
    void linkPaidOnce() throws Exception {
        var link = payments.create(merchantId, "link", new CreatePaymentRequest(null, 10_000, "shared", 10));
        Long other = anotherCustomer();
        transfers.addMoney(other, "deposit", new AddMoneyRequest(100_000));

        var results = race(() -> payments.approveByToken(userId, link.token(), "first"),
                () -> payments.approveByToken(other, link.token(), "second"));

        assertThat(results).containsExactlyInAnyOrder(200, 404);
        Long winner = results.getFirst() == 200 ? userId : other;
        Long loser = winner.equals(userId) ? other : userId;
        var payer = accounts.findByUserId(winner).orElseThrow();
        assertThat(requests.findById(link.id()).orElseThrow().customerAccountId()).isEqualTo(payer.id());
        assertThat(payer.balancePaise()).isEqualTo(90_000);
        assertThat(accounts.findByUserId(loser).orElseThrow().balancePaise()).isEqualTo(100_000);
        assertThat(accounts.findByMerchantId(merchantId).orElseThrow().balancePaise()).isEqualTo(9_800);
        assertThat(eventTypes()).containsExactly("payment.approved");
    }

    // deadlocks if the claim locks the payer's wallet before the ledger does
    @Test
    void twoLinksPaidAtOnce() throws Exception {
        var first = payments.create(merchantId, "first-link", new CreatePaymentRequest(null, 10_000, "first", 10));
        var second = payments.create(merchantId, "second-link", new CreatePaymentRequest(null, 10_000, "second", 10));

        var results = race(() -> payments.approveByToken(userId, first.token(), "first"),
                () -> payments.approveByToken(userId, second.token(), "second"));

        assertThat(results).containsExactly(200, 200);
        assertBalances(80_000, 19_600);
        assertThat(eventTypes()).containsExactly("payment.approved", "payment.approved");
    }

    @Test
    void expiredLinkStaysUnassigned() {
        var link = payments.create(merchantId, "link", new CreatePaymentRequest(null, 10_000, "shared", 10));
        requestId = link.id();
        backdate();
        payments.expireOverdue();

        assertExpired();
        assertThat(request().customerAccountId()).isNull();
        assertThat(status(() -> payments.approveByToken(userId, link.token(), "late"))).isEqualTo(409);
    }

    private Long anotherCustomer() {
        String handle = "other" + userId;
        Long id = users.create(handle + "@example.com", "unused", handle, Role.CUSTOMER, "unused");
        accounts.createForUser(id, handle + "@pay");
        return id;
    }

    private Long createRequest(String order) {
        return payments.create(merchantId, order, new CreatePaymentRequest(upiId, 10_000, order, 10)).id();
    }

    private PaymentRequest request() {
        return requests.findById(requestId).orElseThrow();
    }

    private void backdate() {
        jdbc.sql("UPDATE payment_requests SET expires_at = now() - interval '1 second' WHERE id = ? AND status = 'PENDING'")
                .param(requestId).update();
    }

    private void assertPaidOnce() {
        assertThat(eventTypes()).containsExactly("payment.approved");
        PaymentRequest paid = request();
        assertThat(paid.status()).isEqualTo(Status.APPROVED);
        assertThat(paymentIds()).containsExactly(paid.transactionId());
        Long platform = accounts.findSystemAccountId(SystemType.PLATFORM_FEE);
        assertThat(entries(paid.transactionId())).containsExactlyInAnyOrder(
                new Posting(customerWallet, -10_000), new Posting(merchantWallet, 9_800), new Posting(platform, 200));
        assertBalances(90_000, 9_800);
    }

    private void assertExpired() {
        assertThat(eventTypes()).containsExactly("payment.expired");
        assertThat(request().status()).isEqualTo(Status.EXPIRED);
        assertThat(request().transactionId()).isNull();
        assertThat(paymentIds()).isEmpty();
        assertBalances(100_000, 0);
    }

    private void assertBalances(long customer, long merchant) {
        assertThat(accounts.findByUserId(userId).orElseThrow().balancePaise()).isEqualTo(customer);
        assertThat(accounts.findByMerchantId(merchantId).orElseThrow().balancePaise()).isEqualTo(merchant);
    }

    private List<String> eventTypes() {
        return jdbc.sql("SELECT type FROM outbox_events WHERE merchant_id = ? ORDER BY id")
                .param(merchantId).query(String.class).list();
    }

    private List<Long> paymentIds() {
        return jdbc.sql("""
                SELECT t.id FROM transactions t JOIN ledger_entries e ON e.transaction_id = t.id
                WHERE t.type = 'PAYMENT' AND e.account_id = ?
                """).param(customerWallet).query(Long.class).list();
    }

    private List<Long> refunds(Long original) {
        return jdbc.sql("SELECT id FROM transactions WHERE type = 'REFUND' AND original_transaction_id = ?")
                .param(original).query(Long.class).list();
    }

    private List<Posting> entries(Long transactionId) {
        return jdbc.sql("SELECT account_id, amount_paise FROM ledger_entries WHERE transaction_id = ?")
                .param(transactionId).query(Posting.class).list();
    }

    private List<Integer> race(Runnable first, Runnable second) throws Exception {
        var start = new CyclicBarrier(2);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var other = executor.submit(() -> {
                start.await(10, TimeUnit.SECONDS);
                return status(second);
            });
            start.await(10, TimeUnit.SECONDS);
            return List.of(status(first), other.get(15, TimeUnit.SECONDS));
        }
    }

    private int status(Runnable operation) {
        try {
            operation.run();
            return 200;
        } catch (ResponseStatusException error) {
            return error.getStatusCode().value();
        }
    }
}
