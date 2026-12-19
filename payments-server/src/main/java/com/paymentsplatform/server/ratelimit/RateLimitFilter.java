package com.paymentsplatform.server.ratelimit;

import com.paymentsplatform.server.merchant.ApiKey;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

import java.io.IOException;

public class RateLimitFilter extends OncePerRequestFilter {

    private final RateLimiter rateLimiter;
    private final HandlerExceptionResolver exceptionResolver;

    public RateLimitFilter(RateLimiter rateLimiter, HandlerExceptionResolver exceptionResolver) {
        this.rateLimiter = rateLimiter;
        this.exceptionResolver = exceptionResolver;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

        if (authentication != null && authentication.getPrincipal() instanceof ApiKey apiKey) {
            try {
                rateLimiter.checkApiKey(apiKey.id());
            } catch (TooManyRequestsException ex) {
                // A filter runs before any controller, so hand the error to GlobalExceptionHandler for the usual problem JSON
                exceptionResolver.resolveException(request, response, null, ex);
                return;
            }
        }

        chain.doFilter(request, response);
    }
}
