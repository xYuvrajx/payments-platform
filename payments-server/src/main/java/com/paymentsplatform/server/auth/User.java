package com.paymentsplatform.server.auth;

import java.time.Instant;

public record User(
        Long id,
        String email,
        String passwordHash,
        String name,
        Role role,
        String pinHash,
        int failedPinAttempts,
        Instant pinLockedUntil,
        Instant createdAt,
        boolean demo
) {
    public enum Role { CUSTOMER, MERCHANT }
}
