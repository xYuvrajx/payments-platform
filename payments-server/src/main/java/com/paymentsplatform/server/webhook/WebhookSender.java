package com.paymentsplatform.server.webhook;

import com.paymentsplatform.server.webhook.DeliveryRepository.DueDelivery;
import org.springframework.http.HttpRequest;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.net.ConnectException;
import java.net.http.HttpClient;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;

@Component
public class WebhookSender {

    private static final List<Duration> RETRY_DELAYS = List.of(
            Duration.ofMinutes(1), Duration.ofMinutes(5), Duration.ofMinutes(30),
            Duration.ofHours(2), Duration.ofHours(6), Duration.ofHours(12), Duration.ofHours(24));

    private final DeliveryRepository deliveries;
    private final JsonMapper jsonMapper;
    private final RestClient restClient;

    public WebhookSender(DeliveryRepository deliveries, JsonMapper jsonMapper) {
        this.deliveries = deliveries;
        this.jsonMapper = jsonMapper;

        HttpClient httpClient = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(3)).build();
        // covers the whole reply here, SimpleClientHttpRequestFactory restarts it on every read
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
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
                    .uri(WebhookUrls.requirePublic(delivery.webhookUrl()))
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Pay-Signature", signature)
                    .body(body)
                    .retrieve()
                    .onStatus(HttpStatusCode::isError, WebhookSender::refused)
                    .toBodilessEntity();
            deliveries.markDelivered(delivery.id(), attempts);
        } catch (RuntimeException ex) {
            // Postgres can't store a NUL character
            String error = describe(ex).replace("\0", "");
            if (error.length() > 500) error = error.substring(0, 500);

            if (attempts > RETRY_DELAYS.size()) {
                deliveries.markDead(delivery.id(), attempts, error);
                return;
            }

            deliveries.scheduleRetry(delivery.id(), attempts, error, RETRY_DELAYS.get(attempts - 1));
        }
    }

    private static String describe(RuntimeException ex) {
        if (ex instanceof IllegalArgumentException) return "URL " + ex.getMessage();
        // the JDK client's own messages for these are "Request cancelled" and null
        if (ex.getCause() instanceof HttpTimeoutException) return "No reply in time";
        if (ex.getCause() instanceof ConnectException) return "Connection refused";
        return String.valueOf(ex.getMessage());
    }

    // an error page can be bigger than the heap, so only its start is read
    private static void refused(HttpRequest request, ClientHttpResponse response) throws IOException {
        String body = new String(response.getBody().readNBytes(500), StandardCharsets.UTF_8);
        throw new RestClientException(response.getStatusCode().value() + " " + response.getStatusText() + ": " + (body.isBlank() ? "[no body]" : body));
    }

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
