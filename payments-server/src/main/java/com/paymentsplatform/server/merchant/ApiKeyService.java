package com.paymentsplatform.server.merchant;

import com.paymentsplatform.server.common.Sha256;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;
import java.util.Optional;

@Service
public class ApiKeyService {

    private final ApiKeyRepository apiKeys;
    private final MerchantRepository merchants;
    private final SecureRandom random = new SecureRandom();

    public ApiKeyService(ApiKeyRepository apiKeys, MerchantRepository merchants) {
        this.apiKeys = apiKeys;
        this.merchants = merchants;
    }

    public CreatedApiKey create(Long userId, String name) {
        Merchant merchant = findMerchant(userId);

        String key = newKey();
        ApiKey apiKey = apiKeys.create(merchant.id(), name, Sha256.hex(key));

        return new CreatedApiKey(apiKey, key);
    }

    public List<ApiKey> list(Long userId) {
        Merchant merchant = findMerchant(userId);

        return apiKeys.findByMerchantId(merchant.id());
    }

    public void revoke(Long userId, Long apiKeyId) {
        Merchant merchant = findMerchant(userId);

        if (apiKeys.revoke(apiKeyId, merchant.id())) return;
        if (apiKeys.isRevoked(apiKeyId, merchant.id())) throw new ResponseStatusException(HttpStatus.CONFLICT, "API key already revoked");
        throw new ResponseStatusException(HttpStatus.NOT_FOUND, "API key not found");
    }

    public Optional<ApiKey> findActive(String key) {
        return apiKeys.findActiveByKeyHash(Sha256.hex(key));
    }

    private Merchant findMerchant(Long userId) {
        return merchants.findByOwnerUserId(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Only merchant accounts have API keys"));
    }

    private String newKey() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return "pay_" + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public record CreatedApiKey(ApiKey apiKey, String key) { }
}
