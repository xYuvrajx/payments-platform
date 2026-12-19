package com.paymentsplatform.server.webhook;

import com.paymentsplatform.server.config.KafkaConfig;
import com.paymentsplatform.server.outbox.EventMessage;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
public class WebhookConsumer {

    private final DeliveryRepository deliveries;
    private final JsonMapper jsonMapper;

    public WebhookConsumer(DeliveryRepository deliveries, JsonMapper jsonMapper) {
        this.deliveries = deliveries;
        this.jsonMapper = jsonMapper;
    }

    @KafkaListener(topics = KafkaConfig.PAYMENT_EVENTS, groupId = KafkaConfig.WEBHOOK_GROUP)
    void onEvent(String message) {
        EventMessage event = jsonMapper.readValue(message, EventMessage.class);
        deliveries.createIfWebhookSet(event.id(), event.merchantId());
    }
}
