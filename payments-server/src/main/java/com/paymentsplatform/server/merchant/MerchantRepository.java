package com.paymentsplatform.server.merchant;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public class MerchantRepository {

    private final JdbcClient jdbc;

    public MerchantRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Long create(Long ownerUserId, String name, String webhookSecret) {
        return jdbc.sql("INSERT INTO merchants (owner_user_id, name, webhook_secret) VALUES (?, ?, ?) RETURNING id")
                .params(ownerUserId, name, webhookSecret)
                .query(Long.class)
                .single();
    }

    public Optional<Merchant> findByOwnerUserId(Long ownerUserId) {
        return jdbc.sql("SELECT * FROM merchants WHERE owner_user_id = ?").param(ownerUserId).query(Merchant.class).optional();
    }
}
