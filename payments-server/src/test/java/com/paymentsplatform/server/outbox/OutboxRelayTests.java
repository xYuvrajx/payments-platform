package com.paymentsplatform.server.outbox;

import com.paymentsplatform.server.config.KafkaConfig;
import org.junit.jupiter.api.Test;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.concurrent.CompletableFuture;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class OutboxRelayTests {

    private final OutboxRepository outbox = mock(OutboxRepository.class);
    private final KafkaTemplate<String, String> kafka = mock();
    private final OutboxRelay relay = new OutboxRelay(outbox, kafka, JsonMapper.builder().build());

    @Test
    void emptyBatchDoesNotContactKafka() {
        when(outbox.lockUnpublished(100)).thenReturn(List.of());

        relay.publish();

        verifyNoInteractions(kafka);
    }

    @Test
    void sendsBatchBeforeWaitingAndMarksOnlyAcknowledgedEvents() {
        when(outbox.lockUnpublished(100)).thenReturn(List.of(event(1, 10), event(2, 20)));
        var first = new CompletableFuture<SendResult<String, String>>();
        when(kafka.send(eq(KafkaConfig.PAYMENT_EVENTS), eq("10"), anyString())).thenReturn(first);
        when(kafka.send(eq(KafkaConfig.PAYMENT_EVENTS), eq("20"), anyString())).thenAnswer(call -> {
            first.complete(null);
            return CompletableFuture.failedFuture(new IllegalStateException("Rejected"));
        });

        relay.publish();

        verify(outbox).markPublished(List.of(1L));
    }

    @Test
    void immediateFailureStopsOnlyThatMerchantForThisBatch() {
        when(outbox.lockUnpublished(100)).thenReturn(List.of(event(1, 10), event(2, 10), event(3, 10), event(4, 20)));
        when(kafka.send(eq(KafkaConfig.PAYMENT_EVENTS), eq("10"), anyString()))
                .thenReturn(CompletableFuture.completedFuture(null))
                .thenThrow(new IllegalStateException("Rejected"));
        when(kafka.send(eq(KafkaConfig.PAYMENT_EVENTS), eq("20"), anyString())).thenReturn(CompletableFuture.completedFuture(null));

        relay.publish();

        verify(kafka, times(2)).send(eq(KafkaConfig.PAYMENT_EVENTS), eq("10"), anyString());
        verify(outbox).markPublished(List.of(1L, 4L));
    }

    @Test
    void interruptedWaitLeavesUnansweredEventsForRetry() {
        when(outbox.lockUnpublished(100)).thenReturn(List.of(event(1, 10), event(2, 20)));
        when(kafka.send(eq(KafkaConfig.PAYMENT_EVENTS), eq("10"), anyString())).thenReturn(CompletableFuture.completedFuture(null));
        when(kafka.send(eq(KafkaConfig.PAYMENT_EVENTS), eq("20"), anyString())).thenAnswer(call -> {
            Thread.currentThread().interrupt();
            return new CompletableFuture<>();
        });

        try {
            relay.publish();
            assertTrue(Thread.currentThread().isInterrupted());
        } finally {
            Thread.interrupted();
        }
        verify(outbox).markPublished(List.of(1L));
    }

    private OutboxEvent event(long id, long merchantId) {
        return new OutboxEvent(id, merchantId, "payment.approved", "{}", Instant.EPOCH);
    }
}
