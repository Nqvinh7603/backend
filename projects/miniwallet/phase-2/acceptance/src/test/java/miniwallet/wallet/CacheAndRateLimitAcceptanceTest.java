package miniwallet.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;

/** Labs: cache-aside-va-invalidation, su-co-cache-avalanche-breakdown-penetration, rate-limiting-thuat-toan-va-redis. */
class CacheAndRateLimitAcceptanceTest extends AcceptanceTestBase {

	@Autowired
	StringRedisTemplate redis;

	@Test
	void balanceIsCachedInRedisWithATtl() {
		long a = open("alice", "1000.00");
		assertThat(balance(a)).isEqualByComparingTo("1000.00");
		String key = "balance:" + a;
		assertThat(redis.opsForValue().get(key)).as("cache-aside writes key %s", key).isNotNull();
		assertThat(redis.getExpire(key)).as("TTL in seconds").isPositive();
	}

	@Test
	void balanceIsNeverStaleAfterATransfer() {
		long a = open("alice", "1000.00");
		long b = open("bob", "0");
		assertThat(balance(a)).isEqualByComparingTo("1000.00");
		assertThat(balance(b)).isEqualByComparingTo("0");
		assertThat(transfer(a, b, "300.00").status()).isEqualTo(201);
		assertThat(balance(a)).isEqualByComparingTo("700.00");
		assertThat(balance(b)).isEqualByComparingTo("300.00");
	}

	@Test
	void sixthTransferInAMinuteGets429WithRetryAfter() {
		long a = open("alice", "1000.00");
		long b = open("bob", "0");
		List<Integer> statuses = new ArrayList<>();
		Api.Response last = null;
		for (int i = 0; i < 6; i++) {
			last = transfer(a, b, "1.00");
			statuses.add(last.status());
		}
		assertThat(statuses).containsExactly(201, 201, 201, 201, 201, 429);
		assertThat(last.text("code")).isEqualTo("RATE_LIMITED");
		assertThat(Integer.parseInt(last.header("Retry-After"))).isBetween(1, 60);
		assertThat(dbBalance(a)).isEqualByComparingTo("995.00");
		assertThat(transfer(b, a, "1.00").status()).as("limit is per account").isEqualTo(201);
	}
}
