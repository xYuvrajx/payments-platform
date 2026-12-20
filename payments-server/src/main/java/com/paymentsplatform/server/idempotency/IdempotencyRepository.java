package com.paymentsplatform.server.idempotency;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class IdempotencyRepository {

    private final JdbcClient jdbc;

    public IdempotencyRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // waits for a parallel request with the same key
    public boolean claim(String owner, String key, String requestHash) {
        int rows = jdbc.sql("INSERT INTO idempotency_keys (owner, idempotency_key, request_hash) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
                .params(owner, key, requestHash)
                .update();
        return rows == 1;
    }

    public SavedRequest find(String owner, String key) {
        return jdbc.sql("SELECT request_hash, response_body::text AS response_body FROM idempotency_keys WHERE owner = ? AND idempotency_key = ?")
                .params(owner, key)
                .query(SavedRequest.class)
                .single();
    }

    public void saveResponse(String owner, String key, String responseBody) {
        jdbc.sql("UPDATE idempotency_keys SET response_body = ?::jsonb WHERE owner = ? AND idempotency_key = ?")
                .params(responseBody, owner, key)
                .update();
    }

    public record SavedRequest(String requestHash, String responseBody) { }
}
