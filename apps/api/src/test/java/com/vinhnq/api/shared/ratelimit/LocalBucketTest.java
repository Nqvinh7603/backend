package com.vinhnq.api.shared.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import org.junit.jupiter.api.Test;

/** The in-memory fallback bucket does the same arithmetic as the Redis script. */
class LocalBucketTest {

	static final RateLimiter.Limit THREE_PER_SECOND = new RateLimiter.Limit("t", 3, Duration.ofSeconds(1));

	@Test
	void givenFullBucket_whenBurstAboveCapacity_thenRefusedWithWaitForOneToken() {
		RateLimiter.LocalBucket bucket = new RateLimiter.LocalBucket(3);
		long t = 0;
		assertThat(bucket.take(THREE_PER_SECOND, t).allowed()).isTrue();
		assertThat(bucket.take(THREE_PER_SECOND, t).allowed()).isTrue();
		assertThat(bucket.take(THREE_PER_SECOND, t).allowed()).isTrue();
		RateLimiter.Decision refused = bucket.take(THREE_PER_SECOND, t);
		assertThat(refused.allowed()).isFalse();
		assertThat(refused.retryAfter()).isEqualTo(Duration.ofNanos(333_333_334));
	}

	@Test
	void givenEmptyBucket_whenOneRefillPeriodPasses_thenFullAgainButNeverAboveCapacity() {
		RateLimiter.LocalBucket bucket = new RateLimiter.LocalBucket(3);
		for (int i = 0; i < 3; i++) {
			bucket.take(THREE_PER_SECOND, 0);
		}
		long later = Duration.ofSeconds(10).toNanos();
		int allowed = 0;
		for (int i = 0; i < 5; i++) {
			allowed += bucket.take(THREE_PER_SECOND, later).allowed() ? 1 : 0;
		}
		assertThat(allowed).isEqualTo(3);
	}

}
