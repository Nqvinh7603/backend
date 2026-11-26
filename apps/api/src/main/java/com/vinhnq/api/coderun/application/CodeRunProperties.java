package com.vinhnq.api.coderun.application;

import jakarta.validation.constraints.Min;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.unit.DataSize;
import org.springframework.validation.annotation.Validated;

/**
 * Limits of the code runner, all enforced in Postgres so they hold across API replicas.
 *
 * @param perMinute runs per user per rolling minute (CODE_RUNS_PER_MINUTE)
 * @param perDay runs per user per rolling 24 h (CODE_RUNS_PER_DAY)
 * @param maxQueued global cap on queued jobs, across all users (CODE_MAX_QUEUED); over it new runs get 429
 * @param runnerTimeout a runner counts as online if it sent a heartbeat this recently
 * @param queueTimeout a job still queued after this fails (no runner picked it up)
 * @param maxSource largest accepted source file
 * @param outputBytes stdout cap per test, enforced in the sandbox
 * @param retention finished jobs (with their source) are deleted after this
 */
@Validated
@ConfigurationProperties("app.code-runner")
public record CodeRunProperties(@Min(1) int perMinute, @Min(1) int perDay, @Min(1) int maxQueued,
		Duration runnerTimeout, Duration queueTimeout, DataSize maxSource, DataSize outputBytes, Duration retention) {

	public CodeRunProperties {
		runnerTimeout = runnerTimeout == null ? Duration.ofSeconds(30) : runnerTimeout;
		queueTimeout = queueTimeout == null ? Duration.ofMinutes(3) : queueTimeout;
		maxSource = maxSource == null ? DataSize.ofKilobytes(32) : maxSource;
		outputBytes = outputBytes == null ? DataSize.ofKilobytes(64) : outputBytes;
		retention = retention == null ? Duration.ofDays(30) : retention;
	}

}
