package com.vinhnq.api.shared.cache;

import com.github.benmanes.caffeine.cache.Cache;
import com.vinhnq.api.shared.realtime.ClusterBus;
import com.vinhnq.api.shared.realtime.ClusterMessage;
import com.vinhnq.api.shared.redis.ConditionalOnRedis;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.CacheManager;
import org.springframework.cache.caffeine.CaffeineCache;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * With Redis on, the in-process Caffeine caches (L1) clear on every instance: each evict / clear here is applied
 * locally (as before) and sent over the cluster bus, and the other instance clears that cache too. Without it, the
 * other blue/green color would serve the old menu / flags / plans until its 60 s TTL ends.
 * <p>
 * No Redis L2 tier on purpose: the Redis host is ~25 ms away (p50, measured 12/12/2026) while Postgres is 0.8 ms away
 * and these reads are already served from L1 in microseconds; an L2 hit would be slower than an L1 miss.
 * Same names and spec as {@code spring.cache.*} (Boot's own manager steps back when this bean exists).
 */
@Configuration(proxyBeanMethods = false)
@ConditionalOnRedis
class ClusterCacheConfig {

	@Bean
	CacheManager cacheManager(ClusterBus bus, @Value("${spring.cache.cache-names:}") List<String> names,
			@Value("${spring.cache.caffeine.spec:}") String spec) {
		ClusterCacheManager manager = new ClusterCacheManager(bus);
		if (!spec.isBlank()) {
			manager.setCacheSpecification(spec);
		}
		if (!names.isEmpty()) {
			manager.setCacheNames(names);
		}
		// Our own messages are dispatched here too; the local clear already happened.
		bus.on(ClusterMessage.CACHE, m -> {
			if (!bus.origin().equals(m.origin())) {
				manager.clearLocally(m.target());
			}
		});
		return manager;
	}

	static final class ClusterCacheManager extends CaffeineCacheManager {

		private final ClusterBus bus;

		ClusterCacheManager(ClusterBus bus) {
			this.bus = bus;
		}

		@Override
		protected org.springframework.cache.Cache adaptCaffeineCache(String name, Cache<Object, Object> cache) {
			return new ClusterCache(name, cache, isAllowNullValues(), bus);
		}

		void clearLocally(String name) {
			if (name != null && getCache(name) instanceof ClusterCache c) {
				c.clearLocally();
			}
		}

	}

	/** A Caffeine cache (stats and metrics unchanged) whose removals also reach the other instances. */
	static final class ClusterCache extends CaffeineCache {

		private final ClusterBus bus;

		ClusterCache(String name, Cache<Object, Object> cache, boolean allowNullValues, ClusterBus bus) {
			super(name, cache, allowNullValues);
			this.bus = bus;
		}

		private void broadcast() {
			bus.publish(ClusterMessage.CACHE, getName(), "evict", Map.of());
		}

		void clearLocally() {
			super.clear();
		}

		@Override
		public void evict(Object key) {
			super.evict(key);
			broadcast();
		}

		@Override
		public boolean evictIfPresent(Object key) {
			boolean present = super.evictIfPresent(key);
			broadcast();
			return present;
		}

		@Override
		public void clear() {
			super.clear();
			broadcast();
		}

		@Override
		public boolean invalidate() {
			boolean any = super.invalidate();
			broadcast();
			return any;
		}

	}

}
