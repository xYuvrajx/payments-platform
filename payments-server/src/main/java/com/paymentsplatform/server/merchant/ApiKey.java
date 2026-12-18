package com.paymentsplatform.server.merchant;

import java.time.Instant;

public record ApiKey(
        Long id,
        Long merchantId,
        String name,
        String keyHash,
        Instant revokedAt,
        Instant createdAt
) {
}
