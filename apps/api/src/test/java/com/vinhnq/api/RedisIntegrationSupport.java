package com.vinhnq.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;

import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import org.awaitility.Awaitility;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Integration tests with Redis on (Testcontainers, same image as production, password auth, no TLS). One container and
 * one Spring context for every subclass; tests that stop Redis use their own container ({@code RedisDownFallbackTest}).
 */
public abstract class RedisIntegrationSupport extends IntegrationTestSupport {

	public static final String REDIS_PASSWORD = "test-redis-password";

	public static final GenericContainer<?> REDIS = new GenericContainer<>(DockerImageName.parse("redis:7.4.2-alpine"))
		.withCommand("redis-server", "--requirepass", REDIS_PASSWORD, "--save", "", "--appendonly", "no")
		.withExposedPorts(6379);

	@DynamicPropertySource
	static void redis(DynamicPropertyRegistry registry) {
		if (!REDIS.isRunning()) {
			REDIS.start();
		}
		registry.add("app.redis.url", () -> "redis://" + REDIS.getHost() + ":" + REDIS.getMappedPort(6379));
		registry.add("app.redis.password", () -> REDIS_PASSWORD);
		registry.add("app.redis.open-for", () -> "1s");
		// Generous budgets: a busy CI runner can take over the production 500 ms / 200 ms, and one slow connect or
		// command opens the breaker and silently moves a test onto the in-memory fallbacks.
		registry.add("app.redis.connect-timeout", () -> "5s");
		registry.add("app.redis.command-timeout", () -> "2s");
	}

	/** Opens the user's live stream (async request kept open); its body grows as events arrive. */
	protected MvcResult openStream(AppUser user) throws Exception {
		return mvc.perform(get("/api/events/stream").with(signedInAs(user))).andExpect(request().asyncStarted()).andReturn();
	}

	protected static String body(MvcResult stream) {
		try {
			return stream.getResponse().getContentAsString();
		}
		catch (java.io.UnsupportedEncodingException e) {
			throw new IllegalStateException(e);
		}
	}

	protected static void awaitEvent(MvcResult stream, String type) {
		Awaitility.await().atMost(Duration.ofSeconds(5)).until(() -> body(stream).contains("event:" + type + "\n"));
	}

	/**
	 * Waits for Redis to be fully usable: the client connects in the background at startup, and again each time a
	 * cached (paused) Spring context is reused. The command connection comes up before the pub/sub one, so waiting for
	 * {@code available()} alone lets a test start while a failing pub/sub connect can still open the breaker.
	 */
	protected static void awaitRedis(com.vinhnq.api.shared.redis.RedisGateway redis) {
		Awaitility.await().atMost(Duration.ofSeconds(15)).until(() -> redis.available() && redis.subscribed());
	}

}
