package com.paymentsplatform.server.outbox;

import tools.jackson.databind.JsonNode;

import java.time.Instant;

public record EventMessage(Long id, Long merchantId, String type, Instant createdAt, JsonNode data) {
}
