package com.vinhnq.api.shared.redis;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Optional Redis (cache invalidation fan-out, realtime pub/sub, rate limits). Blank {@code url} = every Redis feature
 * is off and the app behaves exactly as before. Redis only ever holds data that can be lost: orders, quotas and
 * entitlements stay in Postgres.
 * @param url {@code rediss://host:port} (TLS) or {@code redis://host:port}; blank = off (REDIS_URL)
 * @param password AUTH password (REDIS_PASSWORD), never logged
 * @param caFile PEM CA the server certificate must chain to (REDIS_CA_FILE); blank = the JVM trust store
 * @param connectTimeout TCP + TLS connect budget
 * @param commandTimeout every command fails after this; callers then fall back to Postgres / memory
 * @param openFor after a failure, Redis is skipped (fallback used) for this long before it is tried again
 */
@ConfigurationProperties("app.redis")
public record RedisProperties(String url, String password, String caFile, Duration connectTimeout,
		Duration commandTimeout, Duration openFor) {

	public RedisProperties {
		url = url == null ? "" : url.strip();
		connectTimeout = connectTimeout == null ? Duration.ofMillis(500) : connectTimeout;
		commandTimeout = commandTimeout == null ? Duration.ofMillis(200) : commandTimeout;
		openFor = openFor == null ? Duration.ofSeconds(10) : openFor;
	}

	public boolean enabled() {
		return !url.isEmpty();
	}

	@Override
	public String toString() {
		return "RedisProperties[url=" + url + ", password=" + (password == null || password.isEmpty() ? "" : "***")
				+ ", caFile=" + caFile + "]";
	}

}
