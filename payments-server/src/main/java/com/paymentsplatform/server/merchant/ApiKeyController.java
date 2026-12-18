package com.paymentsplatform.server.merchant;

import com.paymentsplatform.server.merchant.ApiKeyDto.ApiKeyResponse;
import com.paymentsplatform.server.merchant.ApiKeyDto.CreateApiKeyRequest;
import com.paymentsplatform.server.merchant.ApiKeyDto.CreatedApiKeyResponse;
import com.paymentsplatform.server.merchant.ApiKeyService.CreatedApiKey;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/merchant/api-keys")
public class ApiKeyController {

    private final ApiKeyService apiKeyService;

    public ApiKeyController(ApiKeyService apiKeyService) {
        this.apiKeyService = apiKeyService;
    }

    @PostMapping
    ResponseEntity<CreatedApiKeyResponse> create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateApiKeyRequest request) {
        Long userId = Long.valueOf(jwt.getSubject());
        CreatedApiKey created = apiKeyService.create(userId, request.name());
        ApiKey apiKey = created.apiKey();
        CreatedApiKeyResponse response = new CreatedApiKeyResponse(apiKey.id(), apiKey.name(), created.key());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    ResponseEntity<List<ApiKeyResponse>> list(@AuthenticationPrincipal Jwt jwt) {
        Long userId = Long.valueOf(jwt.getSubject());
        List<ApiKeyResponse> response = apiKeyService.list(userId).stream()
                .map(apiKey -> new ApiKeyResponse(apiKey.id(), apiKey.name(), apiKey.createdAt(), apiKey.revokedAt()))
                .toList();
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @DeleteMapping("/{apiKeyId}")
    ResponseEntity<Void> revoke(@AuthenticationPrincipal Jwt jwt, @PathVariable Long apiKeyId) {
        Long userId = Long.valueOf(jwt.getSubject());
        apiKeyService.revoke(userId, apiKeyId);
        return ResponseEntity.status(HttpStatus.NO_CONTENT).build();
    }
}
