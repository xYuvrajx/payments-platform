package com.paymentsplatform.server;

import com.paymentsplatform.server.account.AccountRepository;
import com.paymentsplatform.server.auth.User.Role;
import com.paymentsplatform.server.auth.UserRepository;
import com.paymentsplatform.server.ledger.LedgerService;
import com.paymentsplatform.server.ledger.Posting;
import com.paymentsplatform.server.ledger.TransactionType;
import com.paymentsplatform.server.merchant.MerchantRepository;
import com.paymentsplatform.server.transfer.TransferDto.AddMoneyRequest;
import com.paymentsplatform.server.transfer.TransferDto.RecipientResponse;
import com.paymentsplatform.server.transfer.TransferDto.SendMoneyRequest;
import com.paymentsplatform.server.transfer.TransferDto.TransferResponse;
import com.paymentsplatform.server.transfer.TransferService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.IntFunction;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(properties = "jwt.secret=test-only-signing-key-for-context-loads")
@Import(TestcontainersConfig.class)
class TransferServiceTests {

    @Autowired TransferService transfers;
    @Autowired UserRepository users;
    @Autowired AccountRepository accounts;
    @Autowired MerchantRepository merchants;
    @Autowired LedgerService ledger;
    @Autowired JdbcClient jdbc;

    private Wallet alice;
    private Wallet bob;

    @BeforeEach
    void setUp() {
        alice = createWallet();
        bob = createWallet();
    }

    @Test
    void directTransferToMerchantIsRejected() {
        String shop = "shop" + alice.userId();
        Long ownerId = users.create(shop + "@example.com", "unused", shop, Role.MERCHANT, null);
        Long merchantId = merchants.create(ownerId, shop, "unused");
        accounts.createForMerchant(merchantId, shop + "@pay");
        transfers.addMoney(alice.userId(), "deposit", new AddMoneyRequest(500));

        var request = new SendMoneyRequest(shop + "@pay", 500, "1234");
        var error = assertThrows(ResponseStatusException.class, () -> transfers.send(alice.userId(), "order", request));

        assertThat(error.getStatusCode().value()).isEqualTo(400);
        assertWallet(alice, 500, 0);
        assertThat(accounts.findByMerchantId(merchantId).orElseThrow().balancePaise()).isZero();
    }

    @Test
    void recipientLookupFollowsTheSendRules() {
        String shop = "shop" + alice.userId();
        Long ownerId = users.create(shop + "@example.com", "unused", shop, Role.MERCHANT, null);
        accounts.createForMerchant(merchants.create(ownerId, shop, "unused"), shop + "@pay");

        RecipientResponse found = transfers.findRecipient(alice.userId(), " " + bob.upiId().toUpperCase() + " ");
        var unknown = assertThrows(ResponseStatusException.class, () -> transfers.findRecipient(alice.userId(), "missing" + alice.userId() + "@pay"));
        var self = assertThrows(ResponseStatusException.class, () -> transfers.findRecipient(alice.userId(), alice.upiId()));
        var business = assertThrows(ResponseStatusException.class, () -> transfers.findRecipient(alice.userId(), shop + "@pay"));

        assertThat(found).isEqualTo(new RecipientResponse(bob.upiId(), users.findById(bob.userId()).orElseThrow().name()));
        assertThat(unknown.getStatusCode().value()).isEqualTo(404);
        assertThat(self.getStatusCode().value()).isEqualTo(400);
        assertThat(business.getStatusCode().value()).isEqualTo(400);
    }

    @Test
    @Transactional
    void ledgerRejectsRepeatedAccountEvenWhenPostingsBalance() {
        Long id = accounts.findByUserId(alice.userId()).orElseThrow().id();
        List<Posting> postings = List.of(new Posting(id, 500), new Posting(id, -500));

        var error = assertThrows(IllegalStateException.class, () -> ledger.post(TransactionType.TRANSFER, postings));

        assertThat(error.getMessage()).contains("only once");
        assertWallet(alice, 0, 0);
    }

    @Test
    void parallelTransfersKeepEveryWalletInBalance() throws Exception {
        transfers.addMoney(alice.userId(), "deposit", new AddMoneyRequest(100_000));
        transfers.addMoney(bob.userId(), "deposit", new AddMoneyRequest(100_000));

        List<TransferResponse> responses = runTogether(1_000, i -> {
            if (i % 2 == 0) return send(alice, bob, "transfer-" + i, 100);
            return send(bob, alice, "transfer-" + i, 120);
        });

        assertThat(responses).extracting(TransferResponse::transactionId).doesNotHaveDuplicates();
        assertWallet(alice, 110_000, 1_000);
        assertWallet(bob, 90_000, 1_000);
        assertBalancedLedger();
    }

    @Test
    void amountsBelowOneRupeeAreRejected() {
        var topUpError = assertThrows(ResponseStatusException.class, () -> transfers.addMoney(alice.userId(), "small-top-up", new AddMoneyRequest(99)));
        transfers.addMoney(alice.userId(), "one-rupee-top-up", new AddMoneyRequest(100));
        var sendError = assertThrows(ResponseStatusException.class, () -> send(alice, bob, "small-send", 99));
        send(alice, bob, "one-rupee-send", 100);

        assertThat(topUpError.getStatusCode().value()).isEqualTo(400);
        assertThat(sendError.getStatusCode().value()).isEqualTo(400);
        assertWallet(alice, 0, 1);
        assertWallet(bob, 100, 1);
    }

    @Test
    void topUpReplayCreditsOnceAndRejectsChangedAmount() {
        AddMoneyRequest request = new AddMoneyRequest(750);
        var first = transfers.addMoney(alice.userId(), "deposit", request);
        var replay = transfers.addMoney(alice.userId(), "deposit", request);
        var error = assertThrows(ResponseStatusException.class,
                () -> transfers.addMoney(alice.userId(), "deposit", new AddMoneyRequest(800)));

        assertThat(replay).isEqualTo(first);
        assertThat(error.getStatusCode().value()).isEqualTo(422);
        assertWallet(alice, 750, 0);
        assertBalancedLedger();
    }

    @Test
    void replayReturnsOriginalResponse() {
        transfers.addMoney(alice.userId(), "deposit", new AddMoneyRequest(1_500));
        TransferResponse first = send(alice, bob, "order", 500);
        TransferResponse replay = send(alice, bob, "order", 500);

        assertThat(replay).isEqualTo(first);
        assertSingleTransfer(first);
    }

    @Test
    void changingAmountOrRecipientWithSameKeyReturns422() {
        transfers.addMoney(alice.userId(), "deposit", new AddMoneyRequest(1_500));
        Wallet other = createWallet();
        TransferResponse first = send(alice, bob, "order", 500);

        var amountError = assertThrows(ResponseStatusException.class, () -> send(alice, bob, "order", 100));
        var recipientError = assertThrows(ResponseStatusException.class, () -> send(alice, other, "order", 500));

        assertThat(amountError.getStatusCode().value()).isEqualTo(422);
        assertThat(recipientError.getStatusCode().value()).isEqualTo(422);
        assertWallet(other, 0, 0);
        assertSingleTransfer(first);
    }

    @Test
    void simultaneousCopiesMoveMoneyOnce() throws Exception {
        transfers.addMoney(alice.userId(), "deposit", new AddMoneyRequest(1_500));

        List<TransferResponse> responses = runTogether(2, i -> send(alice, bob, "order", 500));

        assertThat(responses.getFirst()).isEqualTo(responses.getLast());
        assertSingleTransfer(responses.getFirst());
    }

    @Test
    void failedTransferRollsBackAndReleasesTheKey() {
        var error = assertThrows(ResponseStatusException.class, () -> send(alice, bob, "order", 500));
        assertThat(error.getStatusCode().value()).isEqualTo(422);
        assertWallet(alice, 0, 0);
        assertWallet(bob, 0, 0);

        transfers.addMoney(alice.userId(), "deposit", new AddMoneyRequest(1_500));
        assertSingleTransfer(send(alice, bob, "order", 500));
    }

    private Wallet createWallet() {
        String handle = UUID.randomUUID().toString().substring(0, 8);
        Long id = users.create(handle + "@example.com", "unused", handle, Role.CUSTOMER, "unused");
        String upiId = handle + "@pay";
        accounts.createForUser(id, upiId);
        return new Wallet(id, upiId);
    }

    private TransferResponse send(Wallet from, Wallet to, String key, long amount) {
        return transfers.send(from.userId(), key, new SendMoneyRequest(to.upiId(), amount, "1234"));
    }

    private List<TransferResponse> runTogether(int count, IntFunction<TransferResponse> send) throws Exception {
        CyclicBarrier start = new CyclicBarrier(count);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<TransferResponse>> tasks = new ArrayList<>();
            for (int i = 0; i < count; i++) {
                int index = i;
                tasks.add(executor.submit(() -> {
                    start.await(30, TimeUnit.SECONDS);
                    return send.apply(index);
                }));
            }

            List<TransferResponse> responses = new ArrayList<>();
            for (var task : tasks) responses.add(task.get(90, TimeUnit.SECONDS));
            return responses;
        }
    }

    private void assertSingleTransfer(TransferResponse response) {
        assertThat(response.toUpiId()).isEqualTo(bob.upiId());
        assertThat(response.amountPaise()).isEqualTo(500);
        assertWallet(alice, 1_000, 1);
        assertWallet(bob, 500, 1);

        List<Long> amounts = jdbc.sql("SELECT amount_paise FROM ledger_entries WHERE transaction_id = ?")
                .param(response.transactionId()).query(Long.class).list();
        assertThat(amounts).containsExactlyInAnyOrder(-500L, 500L);
        assertBalancedLedger();
    }

    private void assertWallet(Wallet wallet, long balance, int transferCount) {
        var account = accounts.findByUserId(wallet.userId()).orElseThrow();
        assertThat(account.balancePaise()).isEqualTo(balance);

        long ledgerBalance = jdbc.sql("SELECT COALESCE(SUM(amount_paise), 0) FROM ledger_entries WHERE account_id = ?")
                .param(account.id()).query(Long.class).single();
        assertThat(ledgerBalance).isEqualTo(balance);

        long count = jdbc.sql("""
                SELECT count(DISTINCT t.id) FROM transactions t
                JOIN ledger_entries e ON e.transaction_id = t.id
                WHERE e.account_id = ? AND t.type = 'TRANSFER'
                """).param(account.id()).query(Long.class).single();
        assertThat(count).isEqualTo(transferCount);
    }

    private void assertBalancedLedger() {
        List<Long> invalid = jdbc.sql("""
                SELECT t.id FROM transactions t LEFT JOIN ledger_entries e ON e.transaction_id = t.id
                WHERE t.type IN ('TOP_UP', 'TRANSFER')
                GROUP BY t.id HAVING count(e.id) <> 2 OR sum(e.amount_paise) <> 0
                """).query(Long.class).list();
        assertThat(invalid).isEmpty();

        long total = jdbc.sql("""
                SELECT (SELECT sum(balance_paise) FROM accounts WHERE system_type IS NULL)
                     + (SELECT sum(e.amount_paise) FROM ledger_entries e
                        JOIN accounts a ON a.id = e.account_id WHERE a.system_type IS NOT NULL)
                """).query(Long.class).single();
        assertThat(total).isZero();
    }

    private record Wallet(Long userId, String upiId) {}
}
