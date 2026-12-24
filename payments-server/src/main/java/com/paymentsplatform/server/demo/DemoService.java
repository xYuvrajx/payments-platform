package com.paymentsplatform.server.demo;

import com.paymentsplatform.server.account.Account;
import com.paymentsplatform.server.account.AccountRepository;
import com.paymentsplatform.server.auth.JwtService;
import com.paymentsplatform.server.auth.UserRepository;
import com.paymentsplatform.server.ledger.LedgerRepository;
import com.paymentsplatform.server.payment.PaymentDto.CreatePaymentRequest;
import com.paymentsplatform.server.payment.PaymentService;
import com.paymentsplatform.server.transfer.TransferDto.AddMoneyRequest;
import com.paymentsplatform.server.transfer.TransferDto.SendMoneyRequest;
import com.paymentsplatform.server.transfer.TransferService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

// a new customer for each visitor, with a week of history made by the real services
@Service
public class DemoService {

    // the dashboard shows this PIN on every screen that asks for one
    private static final String PIN = "1234";

    private final UserRepository users;
    private final AccountRepository accounts;
    private final TransferService transfers;
    private final PaymentService payments;
    private final LedgerRepository ledger;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public DemoService(UserRepository users, AccountRepository accounts, TransferService transfers, PaymentService payments, LedgerRepository ledger, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.users = users;
        this.accounts = accounts;
        this.transfers = transfers;
        this.payments = payments;
        this.ledger = ledger;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public String createAccount() {
        Long userId = users.createDemoCustomer("demo-" + UUID.randomUUID() + "@demo.invalid", "Riya Sharma", passwordEncoder.encode(PIN));
        accounts.createForUser(userId, freeUpiId("riya." + userId));
        Account riya = accounts.findByUserId(userId).orElseThrow();

        Account aman = wallet("aman.verma@pay");
        Account neha = wallet("neha.kapoor@pay");
        Account books = wallet("cornerbooks@pay");
        Account coffee = wallet("bluecup@pay");
        // shared by every demo: locked up front to avoid deadlocks
        accounts.lockWallets(List.of(aman.id(), neha.id(), books.id(), coffee.id()));

        addMoney(riya, 500_000);
        backdate(riya, "6 days 4 hours 12 minutes");
        send(riya, aman, 85_000);
        backdate(riya, "5 days 2 hours 47 minutes");
        Long order = pay(riya, books, "#1042", 49_900);
        backdate(riya, "4 days 7 hours 5 minutes");
        addMoney(neha, 120_000);
        send(neha, riya, 120_000);
        backdate(riya, "3 days 1 hour 33 minutes");
        pay(riya, coffee, "#318", 24_000);
        backdate(riya, "2 days 5 hours 21 minutes");
        payments.refund(books.merchantId(), order, newKey(), 15_000);
        backdate(riya, "1 day 3 hours 54 minutes");
        send(riya, neha, 32_500);
        backdate(riya, "5 hours 9 minutes");

        request(riya, coffee, "#327", 32_000);
        request(riya, books, "#1058", 64_500);

        return jwtService.createToken(userId);
    }

    // anyone can sign up as riya.<number>
    private String freeUpiId(String handle) {
        boolean taken = accounts.findWalletByUpiId(handle + "@pay").isPresent();
        return taken ? handle + "." + UUID.randomUUID().toString().substring(0, 4) + "@pay" : handle + "@pay";
    }

    private Account wallet(String upiId) {
        return accounts.findWalletByUpiId(upiId).orElseThrow();
    }

    private void addMoney(Account to, long amountPaise) {
        transfers.addMoney(to.userId(), newKey(), new AddMoneyRequest(amountPaise));
    }

    private void send(Account from, Account to, long amountPaise) {
        transfers.send(from.userId(), newKey(), new SendMoneyRequest(to.upiId(), amountPaise, PIN));
    }

    private Long pay(Account customer, Account shop, String orderRef, long amountPaise) {
        Long requestId = request(customer, shop, orderRef, amountPaise);
        payments.approve(customer.userId(), requestId, newKey());
        return requestId;
    }

    // open for a day, longer than the one-hour login
    private Long request(Account customer, Account shop, String orderRef, long amountPaise) {
        return payments.create(shop.merchantId(), newKey(), new CreatePaymentRequest(customer.upiId(), amountPaise, orderRef, 1_440)).id();
    }

    private void backdate(Account account, String age) {
        ledger.backdateLatest(account.id(), age);
    }

    private static String newKey() {
        return UUID.randomUUID().toString();
    }
}
