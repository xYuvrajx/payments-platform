package com.paymentsplatform.server.outbox;

import com.paymentsplatform.server.config.KafkaConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Component
public class OutboxRelay {

    private static final Logger log = LoggerFactory.getLogger(OutboxRelay.class);
    private static final int BATCH_SIZE = 100;

    private final OutboxRepository outbox;
    private final KafkaTemplate<String, String> kafka;
    private final JsonMapper jsonMapper;

    public OutboxRelay(OutboxRepository outbox, KafkaTemplate<String, String> kafka, JsonMapper jsonMapper) {
        this.outbox = outbox;
        this.kafka = kafka;
        this.jsonMapper = jsonMapper;
    }

    @Scheduled(fixedDelay = 1_000)
    @Transactional
    void publish() {
        List<OutboxEvent> events = outbox.lockUnpublished(BATCH_SIZE);
        if (events.isEmpty()) return;

        Map<Long, CompletableFuture<?>> sends = new LinkedHashMap<>();
        Set<Long> failedMerchants = new HashSet<>();

        for (OutboxEvent event : events) {
            // An immediate failure holds back only this merchant's remaining events.
            if (failedMerchants.contains(event.merchantId())) continue;

            CompletableFuture<?> future = send(event);
            if (future.isCompletedExceptionally()) failedMerchants.add(event.merchantId());
            sends.put(event.id(), future);
        }

        waitForAcknowledgements(sends.values());

        List<Long> acknowledged = new ArrayList<>();
        for (var entry : sends.entrySet()) {
            Long id = entry.getKey();
            CompletableFuture<?> future = entry.getValue();
            switch (future.state()) {
                case SUCCESS -> acknowledged.add(id);
                case FAILED -> log.warn("Outbox event {} not sent, will retry: {}", id, future.exceptionNow().toString());
                default -> log.warn("Outbox event {} got no answer from Kafka in time, will retry", id);
            }
        }

        outbox.markPublished(acknowledged);
    }

    private CompletableFuture<?> send(OutboxEvent event) {
        try {
            return kafka.send(KafkaConfig.PAYMENT_EVENTS, event.merchantId().toString(), toMessage(event));
        } catch (RuntimeException ex) {
            return CompletableFuture.failedFuture(ex);
        }
    }

    private void waitForAcknowledgements(Collection<CompletableFuture<?>> sends) {
        try {
            CompletableFuture.allOf(sends.toArray(CompletableFuture[]::new)).get(10, TimeUnit.SECONDS);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        } catch (ExecutionException | TimeoutException ex) {
            // Failed or unfinished sends are sorted out one by one afterwards
        }
    }

    private String toMessage(OutboxEvent event) {
        EventMessage message = new EventMessage(event.id(), event.merchantId(), event.type(), event.createdAt(), jsonMapper.readTree(event.payload()));
        return jsonMapper.writeValueAsString(message);
    }
}
