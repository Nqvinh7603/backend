package com.vinhnq.api.shared.realtime;

import java.util.Map;

/**
 * One message between API instances (blue/green may both run). {@code kind} picks the handler: {@code live} goes to
 * the SSE hub, {@code cache} clears an L1 cache. Never carries secrets; live payloads carry ids/codes, not PII.
 * @param target live: {@code user:<id>} or {@code perm:<permission key>}; cache: the cache name
 */
public record ClusterMessage(String id, String origin, String kind, String target, String type,
		Map<String, Object> data) {

	public static final String LIVE = "live";

	public static final String CACHE = "cache";

}
