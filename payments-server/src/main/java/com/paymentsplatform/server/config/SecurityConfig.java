package com.paymentsplatform.server.config;

import com.paymentsplatform.server.merchant.ApiKeyFilter;
import com.paymentsplatform.server.merchant.ApiKeyService;
import com.paymentsplatform.server.ratelimit.GlobalRateLimitFilter;
import com.paymentsplatform.server.ratelimit.RateLimitFilter;
import com.paymentsplatform.server.ratelimit.RateLimiter;
import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.header.HeaderWriterFilter;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerExceptionResolver;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;

@Configuration
public class SecurityConfig {

    @Bean
    @Order(1)
    SecurityFilterChain merchantServerFilterChain(HttpSecurity http, ApiKeyService apiKeyService, RateLimiter rateLimiter, @Qualifier("handlerExceptionResolver") HandlerExceptionResolver exceptionResolver) throws Exception {
        http.securityMatcher("/v1/**");
        http.csrf(AbstractHttpConfigurer::disable);
        http.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS));
        http.authorizeHttpRequests(rules -> rules.anyRequest().authenticated());
        // rate limit before the API key lookup hits Postgres
        http.addFilterAfter(new GlobalRateLimitFilter(rateLimiter, exceptionResolver), HeaderWriterFilter.class);
        http.addFilterBefore(new ApiKeyFilter(apiKeyService), AnonymousAuthenticationFilter.class);
        http.addFilterAfter(new RateLimitFilter(rateLimiter, exceptionResolver), ApiKeyFilter.class);
        http.exceptionHandling(errors -> errors.authenticationEntryPoint(unauthorized(exceptionResolver, "Missing, invalid or revoked API key")));
        return http.build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain securityFilterChain(HttpSecurity http, RateLimiter rateLimiter, @Qualifier("handlerExceptionResolver") HandlerExceptionResolver exceptionResolver) throws Exception {
        http.csrf(AbstractHttpConfigurer::disable);
        http.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS));
        http.authorizeHttpRequests(rules -> rules
                // the error page keeps the real status, a 401 there logs people out
                .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                .requestMatchers("/api/auth/**").permitAll()
                .anyRequest().authenticated());
        http.addFilterAfter(new GlobalRateLimitFilter(rateLimiter, exceptionResolver), HeaderWriterFilter.class);
        http.oauth2ResourceServer(server -> {
            server.jwt(Customizer.withDefaults());
            server.authenticationEntryPoint(unauthorized(exceptionResolver, "Missing, invalid or expired login token"));
        });
        return http.build();
    }

    // send 401s as problem JSON like other errors
    private static AuthenticationEntryPoint unauthorized(HandlerExceptionResolver exceptionResolver, String detail) {
        return (request, response, ex) -> {
            response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
            exceptionResolver.resolveException(request, response, null, new ResponseStatusException(HttpStatus.UNAUTHORIZED, detail));
        };
    }

    @Bean
    SecretKey jwtKey(@Value("${jwt.secret}") String secret) {
        return new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey jwtKey) {
        return NimbusJwtEncoder.withSecretKey(jwtKey).build();
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey jwtKey) {
        return NimbusJwtDecoder.withSecretKey(jwtKey).build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
