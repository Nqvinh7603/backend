package com.vinhnq.api.shared.redis;

import static org.assertj.core.api.Assertions.assertThat;

import io.lettuce.core.AclSetuserArgs;
import io.lettuce.core.KillArgs;
import io.lettuce.core.RedisClient;
import io.lettuce.core.RedisURI;
import io.lettuce.core.api.StatefulRedisConnection;
import io.lettuce.core.protocol.CommandType;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.awaitility.Awaitility;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * The command breaker (rate limits, cache fan-out) must not open because the pub/sub subscriber fails. No Spring
 * context: the gateway is driven directly against its own Redis, since these tests kill pub/sub clients.
 */
@Tag("integration")
class RedisGatewayBreakerTest {

	static final GenericContainer<?> REDIS = new GenericContainer<>(DockerImageName.parse("redis:7.4.2-alpine"))
		.withCommand("redis-server", "--requirepass", "pw", "--save", "")
		.withExposedPorts(6379);

	static RedisClient admin;

	static StatefulRedisConnection<String, String> adminConnection;

	RedisGateway gateway;

	@BeforeAll
	static void startRedis() {
		REDIS.start();
		admin = RedisClient.create(RedisURI.builder(RedisURI.create(url())).withPassword("pw".toCharArray()).build());
		adminConnection = admin.connect();
	}

	@AfterAll
	static void stopRedis() {
		adminConnection.close();
		admin.shutdown();
		REDIS.stop();
	}

	@AfterEach
	void stopGateway() {
		if (gateway != null) {
			gateway.stop();
		}
	}

	static String url() {
		return "redis://" + REDIS.getHost() + ":" + REDIS.getMappedPort(6379);
	}

	RedisGateway gateway(String url, String password) {
		gateway = new RedisGateway(new RedisProperties(url, password, null, Duration.ofSeconds(5),
				Duration.ofSeconds(2), Duration.ofSeconds(1)));
		return gateway;
	}

	/**
	 * Given a Redis user that may run commands but not SUBSCRIBE (the subscriber keeps failing),
	 * when the gateway connects and retries the subscriber for several breaker periods,
	 * then the command breaker never opens: commands (the rate limiter's path) keep reaching Redis.
	 */
	@Test
	void givenSubscriberFailing_whenGatewayRetries_thenCommandBreakerStaysClosed() {
		String user = "nosub" + System.nanoTime();
		adminConnection.sync().aclSetuser(user, AclSetuserArgs.Builder.on()
			.addPassword("userpw")
			.allKeys()
			.allChannels()
			.allCommands()
			.removeCommand(CommandType.SUBSCRIBE));
		RedisGateway redis = gateway(
				"redis://" + user + ":userpw@" + REDIS.getHost() + ":" + REDIS.getMappedPort(6379), null);
		redis.subscribe("sr:test:events", message -> {
		});
		redis.start();
		Awaitility.await().atMost(Duration.ofSeconds(10)).until(redis::available);

		long until = System.currentTimeMillis() + 3_500; // > 3 connector runs with open-for = 1s
		while (System.currentTimeMillis() < until) {
			assertThat(redis.available()).as("command breaker closed").isTrue();
			assertThat(redis.call(c -> c.incr("sr:test:counter"))).isPresent();
			sleep(50);
		}
		assertThat(redis.subscribed()).isFalse();
		assertThat(redis.lastError()).isNull();
	}

	/**
	 * Given a connected gateway with a subscriber,
	 * when the pub/sub connection is killed and a new channel is subscribed while it reconnects,
	 * then the command breaker stays closed, and fan-out resumes on the new channel.
	 */
	@Test
	void givenSubscriberDisconnected_whenSubscribingDuringReconnect_thenBreakerClosedAndFanOutResumes() {
		RedisGateway redis = gateway(url(), "pw");
		redis.subscribe("sr:test:a", message -> {
		});
		redis.start();
		Awaitility.await().atMost(Duration.ofSeconds(10)).until(() -> redis.available() && redis.subscribed());

		List<String> received = new CopyOnWriteArrayList<>();
		adminConnection.sync().clientKill(KillArgs.Builder.typePubsub());
		redis.subscribe("sr:test:b", received::add);

		long until = System.currentTimeMillis() + 2_500;
		while (System.currentTimeMillis() < until) {
			assertThat(redis.available()).as("command breaker closed").isTrue();
			sleep(50);
		}
		Awaitility.await().atMost(Duration.ofSeconds(10)).until(() -> {
			redis.publish("sr:test:b", "hello");
			return received.contains("hello");
		});
	}

	static void sleep(long ms) {
		try {
			Thread.sleep(ms);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException(e);
		}
	}

}
