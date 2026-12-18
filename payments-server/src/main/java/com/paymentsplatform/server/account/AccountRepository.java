package com.paymentsplatform.server.account;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public class AccountRepository {

    private final JdbcClient jdbc;

    public AccountRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void createForUser(Long userId, String upiId) {
        jdbc.sql("INSERT INTO accounts (user_id, upi_id) VALUES (?, ?)").params(userId, upiId).update();
    }

    public void createForMerchant(Long merchantId, String upiId) {
        jdbc.sql("INSERT INTO accounts (merchant_id, upi_id) VALUES (?, ?)").params(merchantId, upiId).update();
    }

    public Optional<Account> findByUserId(Long userId) {
        return jdbc.sql("SELECT * FROM accounts WHERE user_id = ?").param(userId).query(Account.class).optional();
    }

    public Optional<Account> findByMerchantId(Long merchantId) {
        return jdbc.sql("SELECT * FROM accounts WHERE merchant_id = ?").param(merchantId).query(Account.class).optional();
    }
}
