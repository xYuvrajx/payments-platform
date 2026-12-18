package com.paymentsplatform.server.auth;

import com.paymentsplatform.server.auth.AuthDto.CustomerSignupRequest;
import com.paymentsplatform.server.auth.AuthDto.LoginRequest;
import com.paymentsplatform.server.auth.AuthDto.MeResponse;
import com.paymentsplatform.server.auth.AuthDto.MerchantSignupRequest;
import com.paymentsplatform.server.auth.AuthDto.TokenResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/auth/signup")
    ResponseEntity<TokenResponse> signUpCustomer(@Valid @RequestBody CustomerSignupRequest request) {
        TokenResponse response = new TokenResponse(authService.signUpCustomer(request));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/auth/signup/merchant")
    ResponseEntity<TokenResponse> signUpMerchant(@Valid @RequestBody MerchantSignupRequest request) {
        TokenResponse response = new TokenResponse(authService.signUpMerchant(request));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/auth/login")
    ResponseEntity<TokenResponse> login(@Valid @RequestBody LoginRequest request) {
        TokenResponse response = new TokenResponse(authService.login(request));
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @GetMapping("/me")
    ResponseEntity<MeResponse> me(@AuthenticationPrincipal Jwt jwt) {
        MeResponse response = authService.me(Long.valueOf(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }
}
