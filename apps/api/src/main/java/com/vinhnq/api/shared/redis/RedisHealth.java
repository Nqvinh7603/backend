package com.vinhnq.api.shared.redis;

import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.boot.health.contributor.Status;
import org.springframework.stereotype.Component;

/**
 * {@code redis} in /api/actuator/health: UP, or DEGRADED (never DOWN) when Redis is unreachable, because every Redis
 * feature has a fallback. The status order in application.yml ranks DEGRADED below UP, so the overall status (which
 * the container health check and blue/green deploy read) stays UP.
 */
@Component("redis")
@ConditionalOnRedis
class RedisHealth implements HealthIndicator {

	static final Status DEGRADED = new Status("DEGRADED", "Redis unreachable; Postgres / in-memory fallbacks in use");

	private final RedisGateway redis;

	RedisHealth(RedisGateway redis) {
		this.redis = redis;
	}

	@Override
	public Health health() {
		return redis.ping()
			.map(ms -> Health.up().withDetail("rttMs", ms).withDetail("pubSub", redis.subscribed()).build())
			.orElseGet(() -> Health.status(DEGRADED).withDetail("error", String.valueOf(redis.lastError())).build());
	}

}
