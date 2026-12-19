package com.paymentsplatform.server.transfer;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class TransferDto {

    private TransferDto() {}

    public record AddMoneyRequest(
            @Min(value = 100, message = "must be at least ₹1") @Max(value = 10_000_000, message = "must be at most ₹1,00,000") long amountPaise
    ) {
    }

    public record SendMoneyRequest(
            @NotBlank @Size(max = 40) String toUpiId,
            @Min(value = 100, message = "must be at least ₹1") @Max(value = 10_000_000, message = "must be at most ₹1,00,000") long amountPaise,
            @NotBlank @Pattern(regexp = "\\d{4}", message = "must be exactly 4 digits") String pin
    ) {
        public SendMoneyRequest {
            if (toUpiId != null) toUpiId = toUpiId.strip().toLowerCase();
        }
    }

    public record AddMoneyResponse(Long transactionId, long amountPaise) { }

    public record TransferResponse(Long transactionId, String toUpiId, long amountPaise) { }

    public record RecipientResponse(String upiId, String name) { }
}
