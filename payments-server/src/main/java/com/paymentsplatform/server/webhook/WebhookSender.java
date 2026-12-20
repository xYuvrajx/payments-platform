package com.paymentsplatform.server.webhook;

import com.paymentsplatform.server.webhook.DeliveryRepository.DueDelivery;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;

@Component
public class WebhookSender {

    // Waits between tries: 8 tries in all, then the delivery is DEAD until the merchant replays it
    private static final List<Duration> RETRY_DELAYS = List.of(
            Duration.ofMinutes(1), Duration.ofMinutes(5), Duration.ofMinutes(30),
            Duration.ofHours(2), Duration.ofHours(6), Duration.ofHours(12), Duration.ofHours(24));

    private final DeliveryRepository deliveries;
    private final JsonMapper jsonMapper;
    private final RestClient restClient;

    public WebhookSender(DeliveryRepository deliveries, JsonMapper jsonMapper) {
        this.deliveries = deliveries;
        this.jsonMapper = jsonMapper;

        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(3));
        requestFactory.setReadTimeout(Duration.ofSeconds(10));
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
    }

    @Scheduled(fixedDelay = 1_000)
    void sendDue() {
        deliveries.findDue(20).forEach(this::send);
    }

    private void send(DueDelivery delivery) {
        WebhookBody webhook = new WebhookBody("evt_" + delivery.eventId(), delivery.eventType(), delivery.eventCreatedAt(), jsonMapper.readTree(delivery.payload()));
        String body = jsonMapper.writeValueAsString(webhook);
        long timestamp = Instant.now().getEpochSecond();
        String signature = "t=" + timestamp + ",v1=" + hmacSha256(delivery.webhookSecret(), timestamp + "." + body);
        int attempts = delivery.attempts() + 1;

        try {
            restClient.post()
                    .uri(delivery.webhookUrl())
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Pay-Signature", signature)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
            deliveries.markDelivered(delivery.id(), attempts);
        } catch (RuntimeException ex) {
            String error = String.valueOf(ex.getMessage());
            if (error.length() > 500) error = error.substring(0, 500);

            if (attempts > RETRY_DELAYS.size()) {
                deliveries.markDead(delivery.id(), attempts, error);
                return;
            }

            deliveries.scheduleRetry(delivery.id(), attempts, error, RETRY_DELAYS.get(attempts - 1));
        }
    }

    // The merchant recomputes this with its secret: a match proves we sent it, and the timestamp stops old copies being replayed
    private static String hmacSha256(String secret, String text) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(text.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException(ex);
        }
    }

    public record WebhookBody(String id, String type, Instant createdAt, JsonNode data) { }
}
