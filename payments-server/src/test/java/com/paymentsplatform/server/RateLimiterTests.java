package com.paymentsplatform.server;

import com.paymentsplatform.server.ratelimit.RateLimiter;
import com.paymentsplatform.server.ratelimit.TooManyRequestsException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpHeaders;

import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(properties = "jwt.secret=test-only-signing-key-for-context-loads")
@Import(TestcontainersConfig.class)
class RateLimiterTests {

    @Autowired RateLimiter limiter;
    @Autowired StringRedisTemplate redis;

    @Test
    void firstApiRequestLeavesNineteenTokens() {
        long apiKeyId = UUID.randomUUID().getMostSignificantBits();
        limiter.checkApiKey(apiKeyId);

        assertThat(redis.opsForHash().get("rate:api-key:" + apiKeyId, "tokens")).isEqualTo("19");
    }

    @Test
    void onlyOneCallerGetsTheLastToken() throws Exception {
        String email = UUID.randomUUID() + "@example.com";
        for (int i = 0; i < 4; i++) limiter.checkLogin(email);

        CyclicBarrier start = new CyclicBarrier(2);
        Callable<Boolean> take = () -> {
            start.await(5, TimeUnit.SECONDS);
            try {
                limiter.checkLogin(email);
                return true;
            } catch (TooManyRequestsException ex) {
                return false;
            }
        };

        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(take);
            var second = pool.submit(take);
            assertThat(first.get()).isNotEqualTo(second.get());
        }
    }

    @Test
    void emptyBucketReturnsRetryAfterAndRefillsIndependently() {
        String email = UUID.randomUUID() + "@example.com";
        for (int i = 0; i < 5; i++) limiter.checkLogin(email);

        var error = assertThrows(TooManyRequestsException.class, () -> limiter.checkLogin(email));
        assertThat(error.getStatusCode().value()).isEqualTo(429);
        assertThat(Integer.parseInt(error.getHeaders().getFirst(HttpHeaders.RETRY_AFTER))).isBetween(1, 12);
        limiter.checkLogin("other-" + email);

        redis.opsForHash().put("rate:login:" + email, "updated_at", "0");
        for (int i = 0; i < 5; i++) limiter.checkLogin(email);
        assertThrows(TooManyRequestsException.class, () -> limiter.checkLogin(email));
    }
}
