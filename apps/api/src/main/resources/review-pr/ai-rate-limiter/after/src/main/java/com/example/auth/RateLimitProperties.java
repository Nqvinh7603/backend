package com.example.auth;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** app.rate-limit.auth.*: how many auth requests one client may send per window. */
@Validated
@ConfigurationProperties(prefix = "app.rate-limit.auth")
public record RateLimitProperties(
        @Positive int maxRequests, //#ok-4
        @NotNull Duration window) {
}
