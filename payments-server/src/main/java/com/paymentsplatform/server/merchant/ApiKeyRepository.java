package com.paymentsplatform.server.merchant;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class ApiKeyRepository {

    private final JdbcClient jdbc;

    public ApiKeyRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public ApiKey create(Long merchantId, String name, String keyHash) {
        return jdbc.sql("INSERT INTO api_keys (merchant_id, name, key_hash) VALUES (?, ?, ?) RETURNING *")
                .params(merchantId, name, keyHash)
                .query(ApiKey.class)
                .single();
    }

    public List<ApiKey> findByMerchantId(Long merchantId) {
        return jdbc.sql("SELECT * FROM api_keys WHERE merchant_id = ? ORDER BY created_at DESC").param(merchantId).query(ApiKey.class).list();
    }

    public Optional<ApiKey> findActiveByKeyHash(String keyHash) {
        return jdbc.sql("SELECT * FROM api_keys WHERE key_hash = ? AND revoked_at IS NULL").param(keyHash).query(ApiKey.class).optional();
    }

    public boolean revoke(Long id, Long merchantId) {
        int rows = jdbc.sql("UPDATE api_keys SET revoked_at = now() WHERE id = ? AND merchant_id = ? AND revoked_at IS NULL")
                .params(id, merchantId)
                .update();
        return rows == 1;
    }

    public boolean isRevoked(Long id, Long merchantId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM api_keys WHERE id = ? AND merchant_id = ? AND revoked_at IS NOT NULL)")
                .params(id, merchantId)
                .query(Boolean.class)
                .single();
    }
}
