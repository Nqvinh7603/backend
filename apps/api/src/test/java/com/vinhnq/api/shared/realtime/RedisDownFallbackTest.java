package com.vinhnq.api.shared.realtime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.shared.ratelimit.RateLimiter;
import com.vinhnq.api.shared.redis.RedisGateway;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.awaitility.Awaitility;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Redis configured, then gone (container stopped): the app keeps working on its fallbacks and says so in health,
 * without ever going DOWN. Own container, since it is stopped mid-class.
 */
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class RedisDownFallbackTest extends IntegrationTestSupport {

	static final GenericContainer<?> REDIS = new GenericContainer<>(DockerImageName.parse("redis:7.4.2-alpine"))
		.withCommand("redis-server", "--requirepass", "pw", "--save", "")
		.withExposedPorts(6379);

	@DynamicPropertySource
	static void redis(DynamicPropertyRegistry registry) {
		if (!REDIS.isRunning()) {
			REDIS.start();
		}
		registry.add("app.redis.url", () -> "redis://" + REDIS.getHost() + ":" + REDIS.getMappedPort(6379));
		registry.add("app.redis.password", () -> "pw");
		registry.add("app.redis.open-for", () -> "1s");
	}

	@Autowired
	RedisGateway redis;

	@Autowired
	RateLimiter limiter;

	@Autowired
	ClusterBus bus;

	@Autowired
	@org.springframework.beans.factory.annotation.Qualifier("redis")
	org.springframework.boot.health.contributor.HealthIndicator redisHealth;

	@Test
	@Order(1)
	void givenRedisUp_thenHealthUpWithRedisUp() throws Exception {
		Awaitility.await().atMost(Duration.ofSeconds(10)).until(redis::available);
		mvc.perform(get("/api/actuator/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"));
		assertThat(redisHealth.health().getStatus().getCode()).isEqualTo("UP");
	}

	/**
	 * Given Redis was up and then stops,
	 * when health is read, a rate-limited call is made and a live event is published,
	 * then health is UP overall (redis DEGRADED, HTTP 200), limits still apply per instance from memory, and live
	 * events still reach streams through Postgres NOTIFY.
	 */
	@Test
	@Order(2)
	void givenRedisStopped_thenDegradedNotDown_limitsInMemory_eventsViaPostgres() throws Exception {
		REDIS.stop();
		Awaitility.await().atMost(Duration.ofSeconds(10)).until(() -> redis.ping().isEmpty());

		assertThat(redisHealth.health().getStatus().getCode()).isEqualTo("DEGRADED");
		mvc.perform(get("/api/actuator/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"));

		RateLimiter.Limit limit = new RateLimiter.Limit("fallback", 1, Duration.ofMinutes(1));
		String subject = UUID.randomUUID().toString();
		RateLimiter.Decision first = limiter.take(limit, subject);
		assertThat(first.allowed()).isTrue();
		assertThat(first.shared()).isFalse();
		assertThat(limiter.take(limit, subject).allowed()).isFalse();

		// Another instance's event, sent while Redis is down, arrives over LISTEN/NOTIFY.
		AppUser member = existingUser();
		MvcResult stream = mvc.perform(get("/api/events/stream").with(signedInAs(member)))
			.andExpect(request().asyncStarted())
			.andReturn();
		bus.sendRemote(new ClusterMessage("m1", "other-instance", ClusterMessage.LIVE, "user:" + member.id(),
				"pro.granted", Map.of("source", "admin")));
		Awaitility.await().atMost(Duration.ofSeconds(5))
			.until(() -> stream.getResponse().getContentAsString().contains("event:pro.granted"));

		// Logins are not blocked by the outage.
		mvc.perform(post("/api/auth/login").with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"" + uniqueEmail() + "\",\"password\":\"wrong-password-1\"}"))
			.andExpect(status().is4xxClientError())
			.andExpect(result -> assertThat(result.getResponse().getStatus()).isNotEqualTo(429));
	}

}
