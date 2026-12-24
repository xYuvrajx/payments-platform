package com.paymentsplatform.server;

import com.paymentsplatform.server.account.AccountRepository;
import com.paymentsplatform.server.auth.AuthDto.LoginRequest;
import com.paymentsplatform.server.auth.AuthDto.MeResponse;
import com.paymentsplatform.server.auth.AuthService;
import com.paymentsplatform.server.auth.PinService;
import com.paymentsplatform.server.auth.User.Role;
import com.paymentsplatform.server.auth.UserRepository;
import com.paymentsplatform.server.demo.DemoService;
import com.paymentsplatform.server.ledger.LedgerRepository;
import com.paymentsplatform.server.ledger.PassbookEntry;
import com.paymentsplatform.server.payment.PaymentService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(properties = "jwt.secret=test-only-signing-key-for-context-loads")
@Import(TestcontainersConfig.class)
class DemoServiceTests {

    @Autowired DemoService demos;
    @Autowired AuthService auth;
    @Autowired UserRepository users;
    @Autowired AccountRepository accounts;
    @Autowired PinService pins;
    @Autowired PaymentService payments;
    @Autowired LedgerRepository ledger;
    @Autowired JwtDecoder jwtDecoder;
    @Autowired JdbcClient jdbc;

    @Test
    void startsWithHistoryAndRequests() {
        Long userId = userIdOf(demos.createAccount());
        MeResponse me = auth.me(userId);

        assertThat(me.demo()).isTrue();
        assertThat(me.balancePaise()).isEqualTo(443_600);
        assertThat(payments.listPendingForCustomer(userId)).hasSize(2);

        List<PassbookEntry> passbook = ledger.findPassbook(walletOf(userId), 50);
        assertThat(passbook).extracting(PassbookEntry::amountPaise)
                .containsExactly(-32_500L, 15_000L, -24_000L, 120_000L, -49_900L, -85_000L, 500_000L);
        assertThat(passbook.getFirst().balanceAfter()).isEqualTo(443_600);
        assertThat(passbook).extracting(PassbookEntry::createdAt).isSortedAccordingTo((a, b) -> b.compareTo(a));
        assertThat(passbook.getLast().createdAt()).isBefore(Instant.now().minusSeconds(6 * 86_400));
        assertBalancedLedger();
    }

    @Test
    void requestCanBePaidWithShownPin() {
        Long userId = userIdOf(demos.createAccount());
        Long requestId = payments.listPendingForCustomer(userId).getFirst().id();

        pins.verify(userId, "1234");
        payments.approve(userId, requestId, "approve");

        assertThat(auth.me(userId).balancePaise()).isEqualTo(443_600 - 32_000);
        assertBalancedLedger();
    }

    @Test
    void startsWhenUpiIdIsTaken() {
        Long userId = users.create("riya@example.com", "unused", "Riya", Role.CUSTOMER, "unused");
        accounts.createForUser(userId, "riya." + (userId + 1) + "@pay");

        Long demoId = userIdOf(demos.createAccount());

        assertThat(demoId).isEqualTo(userId + 1);
        assertThat(auth.me(demoId).upiId()).matches("riya\\." + demoId + "\\.[0-9a-f]{4}@pay");
    }

    @Test
    void sampleAccountsCannotLogIn() {
        var error = assertThrows(ResponseStatusException.class, () -> auth.login(new LoginRequest("cornerbooks@demo.invalid", "no login")));

        assertThat(error.getStatusCode().value()).isEqualTo(401);
    }

    // deadlocks if demos lock the four shared wallets in different orders
    @Test
    void manyDemosAtOnce() throws Exception {
        int count = 20;
        CyclicBarrier start = new CyclicBarrier(count);
        List<Long> userIds = new ArrayList<>();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<String>> tasks = new ArrayList<>();
            for (int i = 0; i < count; i++) {
                tasks.add(executor.submit(() -> {
                    start.await(30, TimeUnit.SECONDS);
                    return demos.createAccount();
                }));
            }
            for (var task : tasks) userIds.add(userIdOf(task.get(90, TimeUnit.SECONDS)));
        }

        assertThat(userIds).doesNotHaveDuplicates();
        assertThat(userIds).allSatisfy(id -> assertThat(auth.me(id).balancePaise()).isEqualTo(443_600));
        assertBalancedLedger();
    }

    private Long userIdOf(String token) {
        return Long.valueOf(jwtDecoder.decode(token).getSubject());
    }

    private Long walletOf(Long userId) {
        return jdbc.sql("SELECT id FROM accounts WHERE user_id = ?").param(userId).query(Long.class).single();
    }

    private void assertBalancedLedger() {
        List<Long> unbalanced = jdbc.sql("SELECT transaction_id FROM ledger_entries GROUP BY transaction_id HAVING sum(amount_paise) <> 0").query(Long.class).list();
        assertThat(unbalanced).isEmpty();

        List<Long> wrongWallets = jdbc.sql("""
                SELECT a.id FROM accounts a LEFT JOIN ledger_entries e ON e.account_id = a.id
                WHERE a.system_type IS NULL
                GROUP BY a.id HAVING a.balance_paise <> COALESCE(sum(e.amount_paise), 0)
                """).query(Long.class).list();
        assertThat(wrongWallets).isEmpty();
    }
}
