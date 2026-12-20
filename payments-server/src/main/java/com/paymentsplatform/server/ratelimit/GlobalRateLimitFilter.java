package com.paymentsplatform.server.ratelimit;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

import java.io.IOException;

public class GlobalRateLimitFilter extends OncePerRequestFilter {

    private final RateLimiter rateLimiter;
    private final HandlerExceptionResolver exceptionResolver;

    public GlobalRateLimitFilter(RateLimiter rateLimiter, HandlerExceptionResolver exceptionResolver) {
        this.rateLimiter = rateLimiter;
        this.exceptionResolver = exceptionResolver;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        try {
            // Behind a trusted proxy, Tomcat has already put the client's address here (server.forward-headers-strategy)
            rateLimiter.checkRequest(request.getRemoteAddr());
        } catch (TooManyRequestsException ex) {
            exceptionResolver.resolveException(request, response, null, ex);
            return;
        }

        chain.doFilter(request, response);
    }
}
