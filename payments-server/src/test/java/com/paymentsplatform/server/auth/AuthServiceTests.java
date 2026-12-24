package com.paymentsplatform.server.auth;

import com.paymentsplatform.server.account.AccountRepository;
import com.paymentsplatform.server.auth.AuthDto.LoginRequest;
import com.paymentsplatform.server.merchant.MerchantRepository;
import com.paymentsplatform.server.ratelimit.RateLimiter;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AuthServiceTests {

    private final UserRepository users = mock(UserRepository.class);
    private final PasswordEncoder encoder = spy(new BCryptPasswordEncoder(4));
    private final AuthService auth = new AuthService(users, mock(MerchantRepository.class), mock(AccountRepository.class), encoder, mock(JwtService.class), mock(RateLimiter.class));

    @Test
    void unknownEmailStillChecksPassword() {
        when(users.findByEmail("nobody@example.com")).thenReturn(Optional.empty());

        var error = assertThrows(ResponseStatusException.class, () -> auth.login(new LoginRequest("nobody@example.com", "some-password")));

        assertThat(error.getStatusCode().value()).isEqualTo(401);
        verify(encoder).matches(eq("some-password"), startsWith("$2a$"));
    }
}
