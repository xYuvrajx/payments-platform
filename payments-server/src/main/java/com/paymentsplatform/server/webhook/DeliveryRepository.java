package com.paymentsplatform.server.webhook;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Repository
public class DeliveryRepository {

    private final JdbcClient jdbc;

    public DeliveryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // Kafka can hand the same event over twice; the unique event_id makes the second insert do nothing
    public void createIfWebhookSet(Long eventId, Long merchantId) {
        jdbc.sql("""
                        INSERT INTO webhook_deliveries (event_id, merchant_id)
                        SELECT ?, id FROM merchants WHERE id = ? AND webhook_url IS NOT NULL
                        ON CONFLICT (event_id) DO NOTHING
                        """)
                .params(eventId, merchantId)
                .update();
    }

    public List<DueDelivery> findDue(int limit) {
        return jdbc.sql("""
                        SELECT d.id, d.attempts, e.id AS event_id, e.type AS event_type, e.payload::text AS payload,
                               e.created_at AS event_created_at, m.webhook_url, m.webhook_secret
                          FROM webhook_deliveries d
                          JOIN outbox_events e ON e.id = d.event_id
                          JOIN merchants m ON m.id = d.merchant_id
                         WHERE d.status = 'PENDING' AND d.next_attempt_at <= now()
                         ORDER BY d.id
                         LIMIT ?
                        """)
                .param(limit)
                .query(DueDelivery.class)
                .list();
    }

    public void markDelivered(Long id, int attempts) {
        jdbc.sql("UPDATE webhook_deliveries SET status = 'DELIVERED', attempts = ?, last_error = NULL, delivered_at = now() WHERE id = ?")
                .params(attempts, id)
                .update();
    }

    public void scheduleRetry(Long id, int attempts, String error, Duration delay) {
        jdbc.sql("UPDATE webhook_deliveries SET attempts = ?, last_error = ?, next_attempt_at = now() + ? * interval '1 second' WHERE id = ?")
                .params(attempts, error, delay.toSeconds(), id)
                .update();
    }

    public void markDead(Long id, int attempts, String error) {
        jdbc.sql("UPDATE webhook_deliveries SET status = 'DEAD', attempts = ?, last_error = ? WHERE id = ?")
                .params(attempts, error, id)
                .update();
    }

    public List<WebhookDelivery> findByMerchantId(Long merchantId) {
        return jdbc.sql("""
                        SELECT d.*, e.type AS event_type,
                               (e.payload ->> 'paymentRequestId')::bigint AS payment_request_id,
                               e.payload ->> 'orderRef' AS order_ref,
                               (e.payload ->> 'amountPaise')::bigint AS amount_paise
                          FROM webhook_deliveries d
                          JOIN outbox_events e ON e.id = d.event_id AND e.merchant_id = d.merchant_id
                         WHERE d.merchant_id = ?
                         ORDER BY d.id DESC
                        """)
                .param(merchantId)
                .query(WebhookDelivery.class)
                .list();
    }

    public boolean replay(Long id, Long merchantId) {
        int rows = jdbc.sql("UPDATE webhook_deliveries SET status = 'PENDING', attempts = 0, last_error = NULL, delivered_at = NULL, next_attempt_at = now() WHERE id = ? AND merchant_id = ?")
                .params(id, merchantId)
                .update();
        return rows == 1;
    }

    public int replayFailed(Long merchantId) {
        return jdbc.sql("""
                        UPDATE webhook_deliveries
                           SET status = 'PENDING', attempts = 0, last_error = NULL, delivered_at = NULL, next_attempt_at = now()
                         WHERE merchant_id = ? AND status = 'DEAD'
                        """)
                .param(merchantId)
                .update();
    }

    public record DueDelivery(
            Long id,
            int attempts,
            Long eventId,
            String eventType,
            String payload,
            Instant eventCreatedAt,
            String webhookUrl,
            String webhookSecret
    ) {
    }
}
