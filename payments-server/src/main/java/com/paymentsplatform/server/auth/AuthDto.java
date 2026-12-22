package com.paymentsplatform.server.auth;

import com.paymentsplatform.server.auth.User.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class AuthDto {

    private AuthDto() {}

    public record CustomerSignupRequest(
            @NotBlank @Email @Size(max = 255) String email,
            @NotBlank @Size(min = 8, max = 72, message = "must be 8 to 72 characters") String password,
            @NotBlank @Size(max = 100) String name,
            @NotBlank @Pattern(regexp = "[a-z0-9.]{3,30}", message = "must be 3 to 30 letters, digits or dots") String upiHandle,
            @NotBlank @Pattern(regexp = "\\d{4}", message = "must be exactly 4 digits") String pin
    ) {
        public CustomerSignupRequest {
            if (name != null) name = name.strip();
            if (upiHandle != null) upiHandle = upiHandle.strip().toLowerCase();
        }
    }

    public record MerchantSignupRequest(
            @NotBlank @Email @Size(max = 255) String email,
            @NotBlank @Size(min = 8, max = 72, message = "must be 8 to 72 characters") String password,
            @NotBlank @Size(max = 100) String name,
            @NotBlank @Size(max = 100) String businessName,
            @NotBlank @Pattern(regexp = "[a-z0-9.]{3,30}", message = "must be 3 to 30 letters, digits or dots") String upiHandle
    ) {
        public MerchantSignupRequest {
            if (name != null) name = name.strip();
            if (businessName != null) businessName = businessName.strip();
            if (upiHandle != null) upiHandle = upiHandle.strip().toLowerCase();
        }
    }

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {
    }

    public record TokenResponse(String token) {
    }

    public record MeResponse(
            Long id,
            String email,
            String name,
            Role role,
            String upiId,
            long balancePaise,
            String businessName,
            boolean demo
    ) {
    }
}
