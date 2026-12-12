package com.vinhnq.api.realtime.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.shared.ratelimit.RateLimiter;
import com.vinhnq.api.shared.realtime.LiveEvents;
import com.vinhnq.api.shared.redis.RedisGateway;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;

/** REDIS_URL unset (production today): every Redis feature is inert and nothing else changes. */
class LiveStreamOffTest extends IntegrationTestSupport {

	@Autowired
	ApplicationContext context;

	@Autowired
	LiveEvents live;

	@Autowired
	RateLimiter limiter;

	@Test
	void givenNoRedisUrl_thenStream204_noRedisBeans_limiterAlwaysAllows() throws Exception {
		mvc.perform(get("/api/events/stream").with(signedInAs(existingUser()))).andExpect(status().isNoContent());
		assertThat(context.getBeanNamesForType(RedisGateway.class)).isEmpty();
		assertThat(live.enabled()).isFalse();
		RateLimiter.Limit one = new RateLimiter.Limit("off", 1, Duration.ofHours(1));
		assertThat(limiter.take(one, "x").allowed()).isTrue();
		assertThat(limiter.take(one, "x").allowed()).isTrue();
	}

}
