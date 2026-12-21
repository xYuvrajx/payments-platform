package com.paymentsplatform.server.webhook;

import com.paymentsplatform.server.merchant.Merchant;
import com.paymentsplatform.server.merchant.MerchantRepository;
import com.paymentsplatform.server.webhook.WebhookDto.WebhookSettingsResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;
import java.util.Map;

@Service
public class WebhookService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final MerchantRepository merchants;
    private final DeliveryRepository deliveries;

    public WebhookService(MerchantRepository merchants, DeliveryRepository deliveries) {
        this.merchants = merchants;
        this.deliveries = deliveries;
    }

    public static String newSecret() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return "whsec_" + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public WebhookSettingsResponse settings(Long userId) {
        Merchant merchant = findMerchant(userId);

        return new WebhookSettingsResponse(merchant.webhookUrl(), merchant.webhookSecret());
    }

    public WebhookSettingsResponse setUrl(Long userId, String url) {
        Merchant merchant = findMerchant(userId);
        try {
            WebhookUrls.requirePublic(url);
        } catch (IllegalArgumentException ex) {
            ErrorResponseException error = new ErrorResponseException(HttpStatus.BAD_REQUEST);
            error.setDetail("Webhook URL " + ex.getMessage());
            error.getBody().setProperty("errors", Map.of("url", ex.getMessage()));
            throw error;
        }

        merchants.setWebhookUrl(merchant.id(), url);
        return new WebhookSettingsResponse(url, merchant.webhookSecret());
    }

    public WebhookSettingsResponse rotateSecret(Long userId) {
        Merchant merchant = findMerchant(userId);

        String secret = newSecret();
        merchants.setWebhookSecret(merchant.id(), secret);
        return new WebhookSettingsResponse(merchant.webhookUrl(), secret);
    }

    public List<WebhookDelivery> deliveries(Long userId) {
        Merchant merchant = findMerchant(userId);

        return deliveries.findByMerchantId(merchant.id());
    }

    public void replay(Long userId, Long deliveryId) {
        Merchant merchant = findMerchant(userId);

        boolean found = deliveries.replay(deliveryId, merchant.id());
        if (!found) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Webhook delivery not found");
    }

    public int replayFailed(Long userId) {
        Merchant merchant = findMerchant(userId);
        return deliveries.replayFailed(merchant.id());
    }

    private Merchant findMerchant(Long userId) {
        return merchants.findByOwnerUserId(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Merchants only"));
    }
}
