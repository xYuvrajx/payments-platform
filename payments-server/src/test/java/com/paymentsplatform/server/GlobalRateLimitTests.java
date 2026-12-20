package com.paymentsplatform.server;

import com.paymentsplatform.server.merchant.ApiKeyFilter;
import com.paymentsplatform.server.merchant.ApiKeyService;
import jakarta.servlet.Filter;
import jakarta.servlet.http.HttpServlet;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "jwt.secret=test-only-signing-key-for-context-loads")
@Import(TestcontainersConfig.class)
class GlobalRateLimitTests {

    private static final List<String> BOTH_ROUTE_GROUPS = List.of("/api/passbook", "/v1/payment-requests/1");
    private static final AtomicInteger clients = new AtomicInteger();

    @Autowired WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") Filter securityFilters;
    @Autowired List<SecurityFilterChain> chains;
    @Autowired StringRedisTemplate redis;

    MockMvc mvc;

    @AfterEach
    void clearSharedBucket() {
        redis.delete("rate:global");
    }

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(securityFilters).build();
        redis.delete("rate:global");
    }

    @Test
    void eachRequestCountsOnceForItsClientAndOnceForEveryone() throws Exception {
        for (String path : BOTH_ROUTE_GROUPS) {
            String client = newClient();
            redis.delete("rate:global");

            mvc.perform(get(path).with(from(client)));

            assertThat(redis.opsForHash().get("rate:client:" + client, "tokens")).as(path).isEqualTo("29");
            assertThat(redis.opsForHash().get("rate:global", "tokens")).as(path).isEqualTo("199");
        }
    }

    @Test
    void emptyClientBucketTurnsAwayBothRouteGroups() throws Exception {
        String client = newClient();
        empty("rate:client:" + client);

        for (String path : BOTH_ROUTE_GROUPS) {
            mvc.perform(get(path).with(from(client)))
                    .andExpect(status().isTooManyRequests())
                    .andExpect(header().string(HttpHeaders.RETRY_AFTER, "1"))
                    .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.detail").value("Too many requests: try again in 1 s"));
        }
        // Turned away by its own bucket, so it took nothing from everyone's
        assertThat(redis.hasKey("rate:global")).isFalse();

        for (String path : BOTH_ROUTE_GROUPS) {
            mvc.perform(get(path).with(from(newClient()))).andExpect(status().isUnauthorized());
        }
    }

    @Test
    void publicLoginSharesTheClientLimitBeforeBodyValidation() throws Exception {
        String client = newClient();
        empty("rate:client:" + client);

        mvc.perform(post("/api/auth/login").with(from(client)).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string(HttpHeaders.RETRY_AFTER, "1"));
        assertThat(redis.hasKey("rate:global")).isFalse();
    }

    @Test
    void emptySharedBucketTurnsAwayEveryClientOnBothRouteGroups() throws Exception {
        for (String path : BOTH_ROUTE_GROUPS) {
            empty("rate:global");
            mvc.perform(get(path).with(from(newClient())))
                    .andExpect(status().isTooManyRequests())
                    .andExpect(header().string(HttpHeaders.RETRY_AFTER, "1"));
        }
    }

    @Test
    void throttledV1RequestNeverLooksUpItsKey() throws Exception {
        ApiKeyService apiKeys = mock(ApiKeyService.class);
        String client = newClient();

        assertThat(sendThroughV1Filters(apiKeys, client).getStatus()).isEqualTo(401);
        verify(apiKeys).findActive("pay_test");

        empty("rate:client:" + client);
        clearInvocations(apiKeys);
        assertThat(sendThroughV1Filters(apiKeys, client).getStatus()).isEqualTo(429);
        verifyNoInteractions(apiKeys);
    }

    // The real /v1 filters in their real order, with only the key lookup swapped for a mock that records its calls
    private MockHttpServletResponse sendThroughV1Filters(ApiKeyService apiKeys, String client) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/v1/payment-requests/1");
        request.setRemoteAddr(client);
        request.addHeader(HttpHeaders.AUTHORIZATION, "Bearer pay_test");

        Filter[] filters = chains.stream()
                .filter(chain -> chain.matches(request))
                .findFirst()
                .orElseThrow()
                .getFilters().stream()
                .map(filter -> filter instanceof ApiKeyFilter ? new ApiKeyFilter(apiKeys) : filter)
                .toArray(Filter[]::new);

        MockHttpServletResponse response = new MockHttpServletResponse();
        new MockFilterChain(new HttpServlet() { }, filters).doFilter(request, response);
        return response;
    }

    // Leave almost a second before the first available token, even at the shared bucket's higher rate.
    private void empty(String key) {
        int refill = key.equals("rate:global") ? 200 : 30;
        Long nowMillis = redis.execute((RedisCallback<Long>) connection -> connection.serverCommands().time());
        redis.opsForHash().putAll(key, Map.of("tokens", String.valueOf(2 - refill), "updated_at", String.valueOf(nowMillis / 1000.0)));
    }

    // A documentation address no other test uses, so each test starts with a full bucket
    private static String newClient() {
        return "203.0.113." + clients.incrementAndGet();
    }

    private static RequestPostProcessor from(String client) {
        return request -> {
            request.setRemoteAddr(client);
            return request;
        };
    }
}
