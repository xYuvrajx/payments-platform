package com.paymentsplatform.server.account;

import com.paymentsplatform.server.account.Account.SystemType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.List;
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

    public Optional<Account> findWalletByUpiId(String upiId) {
        return jdbc.sql("SELECT * FROM accounts WHERE upi_id = ? AND system_type IS NULL").param(upiId).query(Account.class).optional();
    }

    public Long findSystemAccountId(SystemType systemType) {
        return jdbc.sql("SELECT id FROM accounts WHERE system_type = ?").param(systemType.name()).query(Long.class).single();
    }

    // Locks in id order, so two transfers between the same wallets can't deadlock.
    // System accounts are never locked: they keep no stored balance.
    public List<Account> lockWallets(List<Long> ids) {
        return jdbc.sql("SELECT * FROM accounts WHERE id IN (:ids) AND system_type IS NULL ORDER BY id FOR UPDATE")
                .param("ids", ids)
                .query(Account.class)
                .list();
    }

    public void setBalance(Long id, long balancePaise) {
        jdbc.sql("UPDATE accounts SET balance_paise = ? WHERE id = ?").params(balancePaise, id).update();
    }
}
