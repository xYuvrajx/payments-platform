package com.paymentsplatform.server.webhook;

import com.paymentsplatform.server.webhook.WebhookDto.DeliveryResponse;
import com.paymentsplatform.server.webhook.WebhookDto.SetWebhookRequest;
import com.paymentsplatform.server.webhook.WebhookDto.WebhookSettingsResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/merchant")
public class WebhookController {

    private final WebhookService webhookService;

    public WebhookController(WebhookService webhookService) {
        this.webhookService = webhookService;
    }

    @GetMapping("/webhook")
    ResponseEntity<WebhookSettingsResponse> settings(@AuthenticationPrincipal Jwt jwt) {
        WebhookSettingsResponse response = webhookService.settings(Long.valueOf(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @PutMapping("/webhook")
    ResponseEntity<WebhookSettingsResponse> setUrl(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody SetWebhookRequest request) {
        WebhookSettingsResponse response = webhookService.setUrl(Long.valueOf(jwt.getSubject()), request.url());
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @PostMapping("/webhook/secret")
    ResponseEntity<WebhookSettingsResponse> rotateSecret(@AuthenticationPrincipal Jwt jwt) {
        WebhookSettingsResponse response = webhookService.rotateSecret(Long.valueOf(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @GetMapping("/webhook-deliveries")
    ResponseEntity<List<DeliveryResponse>> deliveries(@AuthenticationPrincipal Jwt jwt) {
        List<DeliveryResponse> response = webhookService.deliveries(Long.valueOf(jwt.getSubject())).stream()
                .map(d -> new DeliveryResponse(d.id(), d.eventId(), d.eventType(), d.paymentRequestId(), d.orderRef(), d.amountPaise(),
                        d.status(), d.attempts(), d.nextAttemptAt(), d.lastError(), d.deliveredAt(), d.createdAt()))
                .toList();
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @PostMapping("/webhook-deliveries/replay-failed")
    ResponseEntity<Map<String, Integer>> replayFailed(@AuthenticationPrincipal Jwt jwt) {
        int count = webhookService.replayFailed(Long.valueOf(jwt.getSubject()));
        return ResponseEntity.ok(Map.of("replayedCount", count));
    }

    @PostMapping("/webhook-deliveries/{id}/replay")
    ResponseEntity<Void> replay(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        webhookService.replay(Long.valueOf(jwt.getSubject()), id);
        return ResponseEntity.status(HttpStatus.NO_CONTENT).build();
    }
}
