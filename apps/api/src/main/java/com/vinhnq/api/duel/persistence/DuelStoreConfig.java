package com.vinhnq.api.duel.persistence;

import com.vinhnq.api.duel.domain.DuelStore;
import com.vinhnq.api.shared.redis.RedisGateway;
import java.time.Clock;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.json.JsonMapper;

/**
 * Redis store when REDIS_URL is set (rooms shared by every instance; Redis down = duels paused with a friendly
 * message, never split between instances), else the in-memory store of this one instance.
 */
@Configuration(proxyBeanMethods = false)
@Slf4j
class DuelStoreConfig {

	@Bean
	DuelStore duelStore(ObjectProvider<RedisGateway> redis, JsonMapper json, Clock clock) {
		RedisGateway gateway = redis.getIfAvailable();
		if (gateway != null) {
			return new RedisDuelStore(gateway, json);
		}
		log.info("Quiz duel rooms in memory (REDIS_URL unset): one instance only");
		return new MemoryDuelStore(json, clock::millis);
	}

}
