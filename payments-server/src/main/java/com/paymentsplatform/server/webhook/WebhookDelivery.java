package com.paymentsplatform.server.webhook;

import java.time.Instant;

public record WebhookDelivery(
        Long id,
        Long eventId,
        String eventType,
        Long paymentRequestId,
        String orderRef,
        Long amountPaise,
        Status status,
        int attempts,
        Instant nextAttemptAt,
        String lastError,
        Instant deliveredAt,
        Instant createdAt
) {
    public enum Status { PENDING, DELIVERED, DEAD }
}
