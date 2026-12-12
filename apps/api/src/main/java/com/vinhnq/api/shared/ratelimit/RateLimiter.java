package com.vinhnq.api.shared.ratelimit;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.vinhnq.api.shared.domain.TooManyRequestsException;
import com.vinhnq.api.shared.redis.RedisGateway;
import com.vinhnq.api.shared.redis.RedisProperties;
import io.lettuce.core.ScriptOutputType;
import java.time.Duration;
import java.util.List;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

/**
 * Token buckets shared by every API instance: one atomic Lua script per check in Redis (refill + take, server clock, so
 * blue and green see the same bucket). Redis unreachable = a per-instance bucket in memory (same numbers), so a Redis
 * outage loosens the limit at most by the number of instances, never blocks anybody. The durable, per-account limits
 * (login lockout, daily quotas) stay in Postgres; these buckets only blunt bursts.
 * <p>
 * Off (always allows) while REDIS_URL is unset, so the app behaves exactly as before until Redis is configured.
 */
@Component
public class RateLimiter {

	/** KEYS[1] bucket; ARGV capacity, refill period ms. Returns {allowed 0/1, retry-after ms}. */
	static final String SCRIPT = """
			local cap = tonumber(ARGV[1])
			local period = tonumber(ARGV[2])
			local t = redis.call('TIME')
			local now = t[1] * 1000 + math.floor(t[2] / 1000)
			local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
			local tokens = tonumber(b[1])
			local ts = tonumber(b[2])
			if tokens == nil then tokens = cap; ts = now end
			tokens = math.min(cap, tokens + (now - ts) * cap / period)
			local allowed = 0
			local wait = 0
			if tokens >= 1 then
			  tokens = tokens - 1
			  allowed = 1
			else
			  wait = math.ceil((1 - tokens) * period / cap)
			end
			redis.call('HSET', KEYS[1], 'tokens', tostring(tokens), 'ts', now)
			redis.call('PEXPIRE', KEYS[1], period + 1000)
			return {allowed, wait}
			""";

	private static final String PREFIX = "sr:rl:";

	private final RedisGateway redis;

	private final boolean enabled;

	private final Cache<String, LocalBucket> local = Caffeine.newBuilder()
		.maximumSize(50_000)
		.expireAfterAccess(Duration.ofHours(1))
		.build();

	private volatile String sha;

	RateLimiter(ObjectProvider<RedisGateway> redis, RedisProperties props) {
		this.redis = redis.getIfAvailable();
		this.enabled = props.enabled();
	}

	/** A bucket of {@code capacity} tokens refilled evenly over {@code period}. */
	public record Limit(String name, int capacity, Duration period) {
	}

	/** Allowed, or the wait before the next token. */
	public record Decision(boolean allowed, Duration retryAfter, boolean shared) {
	}

	/** Takes a token or throws 429 with Retry-After. */
	public void require(Limit limit, String subject) {
		require(limit, subject, false);
	}

	/** {@link #require(Limit, String)}, also limited without Redis when {@code strict} (see {@link #take(Limit, String, boolean)}). */
	public void require(Limit limit, String subject, boolean strict) {
		Decision d = take(limit, subject, strict);
		if (!d.allowed()) {
			throw new TooManyRequestsException("Too many requests; try again shortly", d.retryAfter());
		}
	}

	public Decision take(Limit limit, String subject) {
		return take(limit, subject, false);
	}

	/**
	 * {@code strict}: also limit while REDIS_URL is unset (per-instance bucket in memory), for features whose limit is
	 * part of their design (quiz duel rooms and answers) rather than an extra.
	 */
	public Decision take(Limit limit, String subject, boolean strict) {
		if (!enabled && !strict) {
			return new Decision(true, Duration.ZERO, false);
		}
		String key = PREFIX + limit.name() + ":" + subject;
		if (redis != null) {
			var result = redis.call(c -> {
				String s = sha;
				if (s == null) {
					s = c.scriptLoad(SCRIPT);
					sha = s;
				}
				try {
					List<Long> r = c.evalsha(s, ScriptOutputType.MULTI, new String[] { key },
							String.valueOf(limit.capacity()), String.valueOf(limit.period().toMillis()));
					return r;
				}
				catch (io.lettuce.core.RedisNoScriptException e) {
					sha = null; // Redis restarted (no persistence): load again next time
					List<Long> r = c.eval(SCRIPT, ScriptOutputType.MULTI, new String[] { key },
							String.valueOf(limit.capacity()), String.valueOf(limit.period().toMillis()));
					return r;
				}
			});
			if (result.isPresent()) {
				List<Long> r = result.get();
				return new Decision(r.get(0) == 1L, Duration.ofMillis(r.get(1)), true);
			}
		}
		return local.get(key, k -> new LocalBucket(limit.capacity())).take(limit, System.nanoTime());
	}

	/** Same arithmetic as the script, per instance. */
	static final class LocalBucket {

		private double tokens;

		private long ts = -1;

		LocalBucket(int capacity) {
			this.tokens = capacity;
		}

		synchronized Decision take(Limit limit, long nowNanos) {
			double periodNanos = limit.period().toNanos();
			if (ts >= 0) {
				tokens = Math.min(limit.capacity(), tokens + (nowNanos - ts) * limit.capacity() / periodNanos);
			}
			ts = nowNanos;
			if (tokens >= 1) {
				tokens -= 1;
				return new Decision(true, Duration.ZERO, false);
			}
			long waitNanos = (long) Math.ceil((1 - tokens) * periodNanos / limit.capacity());
			return new Decision(false, Duration.ofNanos(waitNanos), false);
		}

	}

}
