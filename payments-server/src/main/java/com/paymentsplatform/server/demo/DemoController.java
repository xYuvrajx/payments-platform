package com.paymentsplatform.server.demo;

import com.paymentsplatform.server.auth.AuthDto.TokenResponse;
import com.paymentsplatform.server.ratelimit.RateLimiter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DemoController {

    private final DemoService demoService;
    private final RateLimiter rateLimiter;

    public DemoController(DemoService demoService, RateLimiter rateLimiter) {
        this.demoService = demoService;
        this.rateLimiter = rateLimiter;
    }

    @PostMapping("/api/auth/demo")
    ResponseEntity<TokenResponse> start() {
        rateLimiter.checkDemo();
        TokenResponse response = new TokenResponse(demoService.createAccount());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
}
