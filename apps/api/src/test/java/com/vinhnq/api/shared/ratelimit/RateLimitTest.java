package com.vinhnq.api.shared.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.RedisIntegrationSupport;
import com.vinhnq.api.shared.redis.RedisGateway;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/** Token buckets in Redis (shared by every instance). */
class RateLimitTest extends RedisIntegrationSupport {

	@Autowired
	RedisGateway redis;

	@Autowired
	RateLimiter limiter;

	@BeforeEach
	void ready() {
		awaitRedis(redis);
		jdbc.update("update pro_plan set active = true where code = 'PRO_3M'");
	}

	/**
	 * Given a member who already hit "create order" 20 times in 10 minutes,
	 * when they try once more,
	 * then 429 rate_limited with Retry-After, and the bucket lives in Redis (so blue and green share it).
	 */
	@Test
	void givenOrderBurst_when21stOrder_then429WithRetryAfter() throws Exception {
		AppUser member = existingUser();
		for (int i = 0; i < 20; i++) {
			mvc.perform(post("/api/pro/orders").with(signedInAs(member)).with(xsrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"plan\":\"PRO_3M\"}"))
				.andExpect(status().is2xxSuccessful());
		}
		mvc.perform(post("/api/pro/orders").with(signedInAs(member)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON).content("{\"plan\":\"PRO_3M\"}"))
			.andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("rate_limited"))
			.andExpect(header().exists("Retry-After"));
		assertThat(redis.call(c -> c.exists("sr:rl:order:" + member.id()))).contains(1L);
	}

	@Test
	void givenBucket_whenTokensRefill_thenAllowedAgain() throws Exception {
		RateLimiter.Limit limit = new RateLimiter.Limit("test-refill", 2, Duration.ofMillis(400));
		String subject = "s" + System.nanoTime();
		assertThat(limiter.take(limit, subject).allowed()).isTrue();
		assertThat(limiter.take(limit, subject).allowed()).isTrue();
		RateLimiter.Decision third = limiter.take(limit, subject);
		assertThat(third.allowed()).isFalse();
		assertThat(third.shared()).isTrue();
		assertThat(third.retryAfter()).isPositive().isLessThanOrEqualTo(Duration.ofMillis(400));
		Thread.sleep(250);
		assertThat(limiter.take(limit, subject).allowed()).isTrue();
	}

}
