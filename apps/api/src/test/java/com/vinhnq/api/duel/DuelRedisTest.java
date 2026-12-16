package com.vinhnq.api.duel;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.duel.domain.DuelStore;
import com.vinhnq.api.shared.redis.RedisGateway;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import org.awaitility.Awaitility;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Duels with REDIS_URL set: rooms in Redis (compare-and-set script), state fan-out over the cluster bus; then Redis
 * stops and duels pause with {@code duel_unavailable} instead of splitting between instances. Own container (stopped
 * mid-class).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
		properties = { "app.duel.question-time=3s", "app.duel.countdown=200ms" })
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class DuelRedisTest extends DuelSocketSupport {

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
	DuelStore store;

	/** Given Redis up, when two members play, then the room lives in Redis and both get the question and answers. */
	@Test
	@Order(1)
	void givenRedis_whenTwoMembersPlay_thenRoomInRedisAndStatePushed() throws Exception {
		// Same wait as RedisIntegrationSupport.awaitRedis: connected AND pub/sub subscribed (16/12/2026: join got 503
		// duel_unavailable on main after waiting for the connection only).
		Awaitility.await().atMost(Duration.ofSeconds(15)).until(() -> redis.available() && redis.subscribed());
		assertThat(store.shared()).isTrue();
		AppUser host = existingUser();
		AppUser guest = existingUser();
		String code = createRoom(host);
		join(guest, code);
		Client h = connect(host, code);
		Client g = connect(guest, code);
		h.awaitState(r -> r.path("phase").asString().equals("QUESTION"));
		g.answer(0, 3);
		assertThat(g.awaitAck(0)).isEqualTo("ACCEPTED");
		h.awaitState(r -> r.path("players").path(1).path("answered").asBoolean());
		assertThat(store.find(code)).isPresent();
	}

	/** Given Redis stopped, when a member opens a room or reads one, then 503 duel_unavailable (no split brain). */
	@Test
	@Order(2)
	void givenRedisDown_whenOpeningRoom_thenDuelsPaused() throws Exception {
		REDIS.stop();
		Awaitility.await().atMost(Duration.ofSeconds(10)).until(() -> redis.ping().isEmpty());
		mvc.perform(post("/api/duels").with(signedInAs(existingUser())).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"topic\":\"" + topic + "\"}"))
			.andExpect(status().isServiceUnavailable())
			.andExpect(jsonPath("$.error").value("duel_unavailable"));
		mvc.perform(get("/api/duels/abcdef").with(signedInAs(existingUser())))
			.andExpect(status().isServiceUnavailable());
	}

}
