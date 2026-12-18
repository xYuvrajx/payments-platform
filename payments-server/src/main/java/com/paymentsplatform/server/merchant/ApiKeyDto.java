package com.paymentsplatform.server.merchant;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class ApiKeyDto {

    private ApiKeyDto() {}

    public record CreateApiKeyRequest(@NotBlank @Size(max = 100) String name) {
        public CreateApiKeyRequest {
            if (name != null) name = name.strip();
        }
    }

    public record CreatedApiKeyResponse(Long id, String name, String key) { }

    public record ApiKeyResponse(Long id, String name, Instant createdAt, Instant revokedAt) { }
}
