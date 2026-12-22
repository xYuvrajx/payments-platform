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

    // client bucket first so one client can't drain the global one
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

    // one bucket for everyone: the dashboard's proxy hides visitors' addresses
    public void checkDemo() {
        take("demo", 30, 0.1);
    }

    // limits scraping names by guessing UPI IDs
    public void checkRecipientLookup(Long userId) {
        take("recipient-lookup:" + userId, 30, 0.5);
    }

    // let requests through if Redis is down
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
