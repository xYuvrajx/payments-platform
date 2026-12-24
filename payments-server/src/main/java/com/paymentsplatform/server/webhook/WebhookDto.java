package com.paymentsplatform.server.webhook;

import com.paymentsplatform.server.webhook.WebhookDelivery.Status;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class WebhookDto {

    private WebhookDto() {}

    public record SetWebhookRequest(
            @NotBlank(message = "can't be empty")
            @Size(max = 2048, message = "can be at most 2048 characters")
            @Pattern(regexp = "https?://\\S+", message = "must start with http:// or https://")
            String url
    ) {
        public SetWebhookRequest {
            if (url != null) url = url.strip();
        }
    }

    public record WebhookSettingsResponse(String url, String secret) { }

    public record DeliveryResponse(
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
    }
}
