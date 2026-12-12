package com.vinhnq.api.shared.cache;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import com.vinhnq.api.RedisIntegrationSupport;
import com.vinhnq.api.shared.redis.RedisGateway;
import io.lettuce.core.RedisClient;
import io.lettuce.core.RedisURI;
import io.lettuce.core.pubsub.RedisPubSubAdapter;
import io.lettuce.core.pubsub.StatefulRedisPubSubConnection;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.awaitility.Awaitility;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.CacheManager;

/** L1 caches stay consistent across instances: removals go out over Redis, removals from elsewhere clear here. */
class ClusterCacheTest extends RedisIntegrationSupport {

	@Autowired
	RedisGateway redis;

	@Autowired
	CacheManager caches;

	RedisClient spy;

	StatefulRedisPubSubConnection<String, String> spyConnection;

	final List<String> seen = new CopyOnWriteArrayList<>();

	@BeforeEach
	void listen() {
		awaitRedis(redis);
		spy = RedisClient.create(RedisURI.builder()
			.withHost(REDIS.getHost())
			.withPort(REDIS.getMappedPort(6379))
			.withPassword(REDIS_PASSWORD.toCharArray())
			.build());
		spyConnection = spy.connectPubSub();
		spyConnection.addListener(new RedisPubSubAdapter<>() {
			@Override
			public void message(String channel, String message) {
				seen.add(message);
			}
		});
		spyConnection.sync().subscribe("sr:bus");
	}

	@AfterEach
	void close() {
		spyConnection.close();
		spy.shutdown();
	}

	/** Given the menu is cached, when an admin write evicts it here, then the other instance is told to clear it. */
	@Test
	void givenLocalEvict_thenInvalidationPublishedForOtherInstances() {
		caches.getCache("menu-items").put("all", List.of());

		caches.getCache("menu-items").clear();

		Awaitility.await().atMost(Duration.ofSeconds(5))
			.until(() -> seen.stream().anyMatch(m -> m.contains("\"kind\":\"cache\"") && m.contains("\"target\":\"menu-items\"")));
	}

	/**
	 * Given this instance serves a cached plan list,
	 * when another instance (other origin) publishes an invalidation for it,
	 * then the next read here goes back to Postgres and sees the new price.
	 */
	@Test
	void givenOtherInstanceInvalidates_thenLocalCacheCleared_andNextReadIsFresh() throws Exception {
		jdbc.update("update pro_plan set price_vnd = 79000, active = true where code = 'PRO_3M'");
		jdbc.update("update pro_promo set active = false");
		mvc.perform(get("/api/pro/plans")).andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].priceVnd").value(org.hamcrest.Matchers.hasItem(79000)));
		jdbc.update("update pro_plan set price_vnd = 59000 where code = 'PRO_3M'");
		mvc.perform(get("/api/pro/plans")).andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].priceVnd").value(org.hamcrest.Matchers.hasItem(79000))); // L1 hit

		redis.publish("sr:bus", "{\"id\":\"x\",\"origin\":\"other-instance\",\"kind\":\"cache\",\"target\":\"pro-plans\",\"type\":\"evict\",\"data\":{}}");

		Awaitility.await().atMost(Duration.ofSeconds(5)).untilAsserted(() -> mvc.perform(get("/api/pro/plans"))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].priceVnd").value(org.hamcrest.Matchers.hasItem(59000))));
		jdbc.update("update pro_plan set price_vnd = 79000 where code = 'PRO_3M'");
		assertThat(caches.getCache("pro-plans")).isInstanceOf(org.springframework.cache.caffeine.CaffeineCache.class);
	}

}
