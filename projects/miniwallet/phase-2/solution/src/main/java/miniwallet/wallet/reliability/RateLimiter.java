package miniwallet.wallet.reliability;

import java.time.Duration;
import java.util.List;
import miniwallet.wallet.WalletException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Fixed window bắt đầu từ request đầu tiên: INCR + PEXPIRE trong một script Lua nên không có khe giữa hai lệnh.
 * Vượt giới hạn thì ném RateLimitedException mang số giây còn lại của cửa sổ.
 */
@Component
public class RateLimiter {

	private static final RedisScript<Long> SCRIPT = RedisScript.of("""
			local count = redis.call('INCR', KEYS[1])
			if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
			if count > tonumber(ARGV[2]) then return redis.call('PTTL', KEYS[1]) end
			return -1
			""", Long.class);

	private final StringRedisTemplate redis;
	private final int perMinute;

	public RateLimiter(StringRedisTemplate redis, @Value("${miniwallet.rate-limit.transfers-per-minute:5}") int perMinute) {
		this.redis = redis;
		this.perMinute = perMinute;
	}

	public void checkTransfer(long accountId) {
		Long wait = redis.execute(SCRIPT, List.of("rl:transfer:" + accountId), String.valueOf(Duration.ofMinutes(1).toMillis()), String.valueOf(perMinute));
		if (wait != null && wait >= 0) {
			throw new RateLimitedException(Math.max(1, (wait + 999) / 1000));
		}
	}

	public static class RateLimitedException extends WalletException {

		private final long retryAfterSeconds;

		public RateLimitedException(long retryAfterSeconds) {
			super(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", "too many transfers, retry in " + retryAfterSeconds + " s");
			this.retryAfterSeconds = retryAfterSeconds;
		}

		public long retryAfterSeconds() {
			return retryAfterSeconds;
		}
	}
}
