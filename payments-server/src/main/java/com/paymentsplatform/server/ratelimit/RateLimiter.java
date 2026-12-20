package com.paymentsplatform.server.ratelimit;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class RateLimiter {

    private static final Logger log = LoggerFactory.getLogger(RateLimiter.class);
    private static final RedisScript<Long> TOKEN_BUCKET = RedisScript.of(new ClassPathResource("ratelimit/token_bucket.lua"), Long.class);

    private final StringRedisTemplate redis;

    public RateLimiter(StringRedisTemplate redis) {
        this.redis = redis;
    }

    // Every /api and /v1 request, before it's authenticated: 30 a second from one client and 200 a second in all.
    // The client's own bucket goes first, so one client's flood can't use up everyone's share
    public void checkRequest(String clientAddress) {
        take("client:" + clientAddress, 30, 30);
        take("global", 200, 200);
    }

    public void checkApiKey(Long apiKeyId) {
        take("api-key:" + apiKeyId, 20, 10);
    }

    public void checkLogin(String email) {
        take("login:" + email, 5, 5.0 / 60);
    }

    // Each lookup shows someone's name, so 30 a minute keeps anyone from collecting names by trying UPI IDs
    public void checkRecipientLookup(Long userId) {
        take("recipient-lookup:" + userId, 30, 0.5);
    }

    // If Redis is down, the request goes through: losing rate limits for a while is better than stopping payments
    private void take(String key, int capacity, double refillPerSecond) {
        Long waitSeconds;
        try {
            waitSeconds = redis.execute(TOKEN_BUCKET, List.of("rate:" + key), String.valueOf(capacity), String.valueOf(refillPerSecond));
        } catch (RuntimeException ex) {
            log.warn("Rate limit skipped, Redis unavailable: {}", ex.toString());
            return;
        }

        if (waitSeconds != null && waitSeconds > 0) throw new TooManyRequestsException(waitSeconds);
    }
}
