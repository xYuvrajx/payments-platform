package com.paymentsplatform.server.merchant;

import java.time.Instant;

public record Merchant(
        Long id,
        Long ownerUserId,
        String name,
        String webhookUrl,
        String webhookSecret,
        Instant createdAt
) {
}
