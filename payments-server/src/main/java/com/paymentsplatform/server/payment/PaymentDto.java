package com.paymentsplatform.server.payment;

import com.paymentsplatform.server.payment.PaymentRequest.Status;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class PaymentDto {

    private PaymentDto() {}

    // no customerUpiId makes a payment link
    public record CreatePaymentRequest(
            @Size(max = 40, message = "UPI ID can be at most 40 characters") String customerUpiId,
            @Min(value = 100, message = "must be at least ₹1") @Max(value = 10_000_000, message = "must be at most ₹1,00,000") long amountPaise,
            @NotBlank(message = "Order reference can't be empty") @Size(max = 100, message = "Order reference can be at most 100 characters") String orderRef,
            @Min(1) @Max(1440) int expiresInMinutes
    ) {
        public CreatePaymentRequest {
            if (customerUpiId != null) customerUpiId = customerUpiId.isBlank() ? null : customerUpiId.strip().toLowerCase();
            if (orderRef != null) orderRef = orderRef.strip();
        }
    }

    public record ApproveRequest(
            @NotBlank @Pattern(regexp = "\\d{4}", message = "must be exactly 4 digits") String pin
    ) {
    }

    public record RefundRequest(
            @Positive @Max(value = 10_000_000, message = "must be at most ₹1,00,000") long amountPaise
    ) {
    }

    public record PaymentRequestResponse(
            Long id,
            String token,
            String merchantName,
            String customerUpiId,
            String orderRef,
            long amountPaise,
            Status status,
            Instant expiresAt,
            long refundedPaise,
            Instant createdAt
    ) {
    }

    public record PayPageResponse(
            String token,
            String merchantName,
            String merchantUpiId,
            String orderRef,
            long amountPaise,
            Status status,
            Instant expiresAt,
            boolean forYou
    ) {
    }

    public record PaymentEventData(Long paymentRequestId, String orderRef, long amountPaise, long refundedPaise, Status status) { }

    public record RefundResponse(Long paymentRequestId, Long transactionId, long amountPaise, long refundedPaise, Status status) { }
}
