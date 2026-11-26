package com.vinhnq.runner;

import java.net.InetAddress;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Everything comes from the environment so a second runner host is just another compose file with other values.
 *
 * @param dbUrl JDBC URL of the API's Postgres (DB_URL)
 * @param runnerId unique per runner process (RUNNER_ID, default host name + random suffix)
 * @param slots one I/O directory per sandbox container (SLOT_DIRS, comma separated): concurrency = slots.size()
 * @param poll how often to look for jobs when no NOTIFY arrived (POLL_INTERVAL_MS)
 * @param heartbeat how often to refresh the code_runner row (HEARTBEAT_MS)
 * @param compileTimeout javac budget per job (COMPILE_TIMEOUT_MS)
 */
public record RunnerConfig(String dbUrl, String dbUser, String dbPassword, String runnerId, List<Path> slots,
		Duration poll, Duration heartbeat, Duration compileTimeout) {

	public static RunnerConfig fromEnv(Map<String, String> env) {
		String slots = env.getOrDefault("SLOT_DIRS", "/sandbox/1");
		return new RunnerConfig(require(env, "DB_URL"), require(env, "DB_USER"), require(env, "DB_PASSWORD"),
				env.getOrDefault("RUNNER_ID", defaultId()),
				Arrays.stream(slots.split(",")).map(String::trim).filter(s -> !s.isEmpty()).map(Path::of).toList(),
				Duration.ofMillis(Long.parseLong(env.getOrDefault("POLL_INTERVAL_MS", "1000"))),
				Duration.ofMillis(Long.parseLong(env.getOrDefault("HEARTBEAT_MS", "10000"))),
				Duration.ofMillis(Long.parseLong(env.getOrDefault("COMPILE_TIMEOUT_MS", "20000"))));
	}

	public RunnerConfig {
		if (slots.isEmpty()) {
			throw new IllegalArgumentException("SLOT_DIRS lists no sandbox slot");
		}
		if (runnerId.length() > 100) {
			throw new IllegalArgumentException("RUNNER_ID longer than 100 characters");
		}
	}

	private static String require(Map<String, String> env, String key) {
		String value = env.get(key);
		if (value == null || value.isBlank()) {
			throw new IllegalArgumentException(key + " is required");
		}
		return value;
	}

	private static String defaultId() {
		String host;
		try {
			host = InetAddress.getLocalHost().getHostName();
		}
		catch (Exception e) {
			host = "runner";
		}
		return host + "-" + UUID.randomUUID().toString().substring(0, 8);
	}

}
