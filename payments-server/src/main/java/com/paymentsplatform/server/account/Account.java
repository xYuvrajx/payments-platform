package com.paymentsplatform.server.account;

import java.time.Instant;

public record Account(
        Long id,
        String upiId,
        Long userId,
        Long merchantId,
        SystemType systemType,
        long balancePaise,
        Instant createdAt
) {
    public enum SystemType { TOP_UP, PLATFORM_FEE }
}
