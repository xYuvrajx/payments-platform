package com.paymentsplatform.server.outbox;

import java.time.Instant;

public record OutboxEvent(Long id, Long merchantId, String type, String payload, Instant createdAt) {
}
