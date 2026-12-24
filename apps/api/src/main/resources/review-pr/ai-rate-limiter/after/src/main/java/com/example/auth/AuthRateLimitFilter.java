package com.example.auth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Fixed-window rate limit for /api/auth/** (login, OTP, password reset), keyed by client IP.
 * Stops credential stuffing and OTP brute force before the request reaches the auth controllers.
 */
@Component
@EnableConfigurationProperties(RateLimitProperties.class)
public class AuthRateLimitFilter extends OncePerRequestFilter {

    private final RateLimitProperties properties;
    // ConcurrentHashMap keeps the counters thread-safe without any explicit locking.
    private final Map<String, Window> windows = new ConcurrentHashMap<>(); //#counters-never-evicted

    public AuthRateLimitFilter(RateLimitProperties properties) {
        this.properties = properties;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getServletPath().startsWith("/api/auth/"); //#ok-1
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String clientIp = clientIp(request);
        long windowId = System.currentTimeMillis() / properties.window().toMillis();

        Window window = windows.get(clientIp); //#non-atomic-counter
        if (window == null || window.id() != windowId) {
            window = new Window(windowId, 0);
        }
        window = window.increment();
        windows.put(clientIp, window); //#non-atomic-counter

        if (window.count() > properties.maxRequests()) { //#ok-2
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader("Retry-After", String.valueOf(properties.window().toSeconds()));
            response.setContentType(MediaType.APPLICATION_JSON_VALUE); //#ok-3
            response.getWriter().write("{\"error\":\"too_many_requests\"}"); //#ok-3
            return;
        }
        chain.doFilter(request, response);
    }

    /** The load balancer puts the original client first in X-Forwarded-For. */
    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For"); //#spoofable-client-ip
        if (forwarded != null && !forwarded.isBlank()) { //#spoofable-client-ip
            return forwarded.split(",")[0].trim(); //#spoofable-client-ip
        }
        return request.getRemoteAddr();
    }

    private record Window(long id, int count) {

        Window increment() {
            return new Window(id, count + 1);
        }
    }
}
