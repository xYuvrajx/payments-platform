package com.paymentsplatform.server.merchant;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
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
        ApiKey apiKey = apiKeys.create(merchant.id(), name, hash(key));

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
        return apiKeys.findActiveByKeyHash(hash(key));
    }

    private Merchant findMerchant(Long userId) {
        return merchants.findByOwnerUserId(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Only merchant accounts have API keys"));
    }

    private String newKey() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return "pay_" + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String hash(String key) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    public record CreatedApiKey(ApiKey apiKey, String key) { }
}
