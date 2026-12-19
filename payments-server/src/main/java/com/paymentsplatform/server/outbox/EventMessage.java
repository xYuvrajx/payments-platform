package com.paymentsplatform.server.outbox;

import tools.jackson.databind.JsonNode;

import java.time.Instant;

// What goes on the Kafka topic: the whole event, so any consumer can use it without reading our database
public record EventMessage(Long id, Long merchantId, String type, Instant createdAt, JsonNode data) {
}
