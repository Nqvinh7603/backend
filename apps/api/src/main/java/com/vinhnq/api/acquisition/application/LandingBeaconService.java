package com.vinhnq.api.acquisition.application;

import com.vinhnq.api.acquisition.domain.Source;
import com.vinhnq.api.shared.config.InternalProperties;
import com.vinhnq.api.shared.domain.ReaderAgent;
import com.vinhnq.api.shared.ratelimit.RateLimiter;
import com.vinhnq.api.shared.redis.RedisGateway;
import com.vinhnq.api.shared.redis.RedisProperties;
import io.lettuce.core.SetArgs;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

/**
 * Browser landing beacon: rate-limited, at most one counted landing per (hashed address, source) and Vietnam day.
 * Redis {@code SET NX} when configured; otherwise an in-memory set per instance (same pattern as {@link RateLimiter}).
 */
@Service
@Slf4j
public class LandingBeaconService {

	public static final ZoneId DAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	static final RateLimiter.Limit BEACON_LIMIT = new RateLimiter.Limit("landing-beacon", 10, Duration.ofHours(1));

	private static final String DEDUPE_PREFIX = "sr:landing-dedupe:";

	private final AcquisitionService acquisition;

	private final RateLimiter rateLimiter;

	private final RedisGateway redis;

	private final boolean redisConfigured;

	private final Clock clock;

	private final byte[] hashKey;

	private final Cache<String, Boolean> localDedupe = Caffeine.newBuilder()
		.maximumSize(100_000)
		.expireAfterWrite(Duration.ofHours(30))
		.build();

	private final Cache<String, Boolean> warnOnce = Caffeine.newBuilder()
		.maximumSize(10_000)
		.expireAfterWrite(Duration.ofHours(1))
		.build();

	/** What happened to one beacon (endpoint still answers 204). */
	public enum Outcome {

		COUNTED, DUPLICATE, RATE_LIMITED, BOT, INVALID_SOURCE

	}

	LandingBeaconService(AcquisitionService acquisition, RateLimiter rateLimiter,
			ObjectProvider<RedisGateway> redis, RedisProperties redisProperties, InternalProperties internal,
			Clock clock) {
		this.acquisition = acquisition;
		this.rateLimiter = rateLimiter;
		this.redis = redis.getIfAvailable();
		this.redisConfigured = redisProperties.enabled();
		this.clock = clock;
		String secret = internal.enabled() ? internal.contentToken() : "steelreed-landing-beacon";
		this.hashKey = ("landing-beacon:" + secret).getBytes(StandardCharsets.UTF_8);
	}

	public void beacon(String ip, String source, String userAgent) {
		record(ip, source, userAgent, clock.instant());
	}

	/** {@code now} is a parameter so tests can cross Vietnam midnight without mocking the clock bean. */
	public Outcome record(String ip, String source, String userAgent, Instant now) {
		if (!ReaderAgent.isReader(userAgent)) {
			return Outcome.BOT;
		}
		String address = ip == null || ip.isBlank() ? "none" : ip.strip();
		LocalDate day = LocalDate.ofInstant(now, DAY_ZONE);
		String ipHash = hash(day + "\nip\n" + address);
		String logPrefix = ipHash.substring(0, 8);

		if (!rateLimiter.take(BEACON_LIMIT, address, true).allowed()) {
			logDropOnce(logPrefix, userAgent, "rate", now);
			return Outcome.RATE_LIMITED;
		}
		if (!Source.isValid(source)) {
			return Outcome.INVALID_SOURCE;
		}
		if (!claimDailySlot(day, ipHash, source)) {
			logDropOnce(logPrefix, userAgent, "dedupe", now);
			return Outcome.DUPLICATE;
		}
		acquisition.countLandingBeacon(source, userAgent, now);
		return Outcome.COUNTED;
	}

	private boolean claimDailySlot(LocalDate day, String ipHash, String source) {
		String normalized = source == null ? "" : source;
		String key = DEDUPE_PREFIX + day + ":" + ipHash.substring(0, 24) + ":" + normalized;
		Duration ttl = ttlUntilNextVnDay(day);
		if (redis != null && redisConfigured) {
			long millis = Math.max(60_000, ttl.toMillis());
			var claimed = redis.call(c -> c.set(key, "1", SetArgs.Builder.nx().px(millis)));
			if (claimed.isPresent()) {
				return "OK".equals(claimed.get());
			}
		}
		return localDedupe.asMap().putIfAbsent(key, Boolean.TRUE) == null;
	}

	private Duration ttlUntilNextVnDay(LocalDate day) {
		Instant end = day.plusDays(1).atStartOfDay(DAY_ZONE).toInstant();
		Duration left = Duration.between(clock.instant(), end);
		return left.isNegative() ? Duration.ofHours(1) : left.plusMinutes(5);
	}

	private void logDropOnce(String ipHashPrefix, String userAgent, String reason, Instant now) {
		long hour = now.getEpochSecond() / 3600;
		String warnKey = ipHashPrefix + ":" + hour;
		if (warnOnce.asMap().putIfAbsent(warnKey, Boolean.TRUE) != null) {
			return;
		}
		String ua = userAgent == null ? "" : userAgent.strip();
		if (ua.length() > 200) {
			ua = ua.substring(0, 200);
		}
		log.warn("Landing beacon dropped ({}) ipHash={} ua={}", reason, ipHashPrefix, ua);
	}

	private String hash(String value) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(hashKey, "HmacSHA256"));
			return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
		}
		catch (GeneralSecurityException ex) {
			throw new IllegalStateException(ex);
		}
	}

}