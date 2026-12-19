package com.paymentsplatform.server.outbox;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public class OutboxRepository {

    private final JdbcClient jdbc;

    public OutboxRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void add(Long merchantId, String type, String payload) {
        jdbc.sql("INSERT INTO outbox_events (merchant_id, type, payload) VALUES (?, ?, ?::jsonb)").params(merchantId, type, payload).update();
    }

    // SKIP LOCKED: a second app instance takes the next rows instead of waiting for these
    public List<OutboxEvent> lockUnpublished(int limit) {
        return jdbc.sql("""
                        SELECT id, merchant_id, type, payload::text AS payload, created_at
                          FROM outbox_events
                         WHERE published_at IS NULL
                         ORDER BY id
                         LIMIT ?
                           FOR UPDATE SKIP LOCKED
                        """)
                .param(limit)
                .query(OutboxEvent.class)
                .list();
    }

    public void markPublished(List<Long> ids) {
        if (ids.isEmpty()) return;

        jdbc.sql("UPDATE outbox_events SET published_at = now() WHERE id IN (:ids)").param("ids", ids).update();
    }
}
