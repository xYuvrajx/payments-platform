package com.paymentsplatform.server.payment;

import java.time.Instant;

public record PaymentRequest(
        Long id,
        String token,
        Long merchantId,
        String merchantName,
        String merchantUpiId,
        Long customerAccountId,
        String customerUpiId,
        String orderRef,
        long amountPaise,
        Status status,
        Instant expiresAt,
        long refundedPaise,
        Long transactionId,
        Instant createdAt
) {
    public enum Status { PENDING, APPROVED, DECLINED, EXPIRED, REFUNDED }
}
