package com.vinhnq.api.shared.config;

import org.springframework.cache.annotation.EnableCaching;
import org.springframework.context.annotation.Configuration;
import org.springframework.resilience.annotation.EnableResilientMethods;

/**
 * Spring Framework 7 resilience ({@code @Retryable}, {@code @ConcurrencyLimit}) for calls leaving the process (SMTP,
 * Cloudflare), and the Caffeine cache for read-mostly public data. Native Spring rather than Resilience4j: the
 * outboxes already give durable retries with backoff, so a short in-call retry for transient I/O plus a concurrency
 * cap is all that is missing; no circuit breaker needed for two low-volume integrations.
 */
@Configuration(proxyBeanMethods = false)
@EnableResilientMethods
@EnableCaching
class ResilienceConfig {

}
