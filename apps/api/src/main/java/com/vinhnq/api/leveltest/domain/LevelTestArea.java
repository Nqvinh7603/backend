package com.vinhnq.api.leveltest.domain;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

/**
 * The seven core areas the level test covers, each a set of interview topics (folders of {@code src/content/interview}).
 * Topics outside every area (DevOps, security, AI, behavioral, OOP, testing) are never asked.
 */
public enum LevelTestArea {

	JAVA("java", List.of("java-core", "collections-dsa")),
	CONCURRENCY("concurrency", List.of("concurrency")),
	JVM("jvm", List.of("jvm")),
	DATABASE("database", List.of("sql-queries", "transactions", "data-modeling")),
	SPRING("spring", List.of("spring-boot", "jpa-hibernate", "web-api")),
	MESSAGING("messaging", List.of("caching-redis", "messaging-kafka")),
	SYSTEM_DESIGN("system-design", List.of("system-design", "microservices"));

	private final String key;

	private final List<String> topics;

	LevelTestArea(String key, List<String> topics) {
		this.key = key;
		this.topics = topics;
	}

	public String key() {
		return key;
	}

	public List<String> topics() {
		return topics;
	}

	public static Optional<LevelTestArea> ofTopic(String topic) {
		return Arrays.stream(values()).filter(a -> a.topics.contains(topic)).findFirst();
	}

	public static Optional<LevelTestArea> fromKey(String key) {
		return Arrays.stream(values()).filter(a -> a.key.equals(key)).findFirst();
	}

}
