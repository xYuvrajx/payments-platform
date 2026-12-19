package com.paymentsplatform.server.payment;

import java.time.Instant;

public record PaymentRequest(
        Long id,
        Long merchantId,
        String merchantName,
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
