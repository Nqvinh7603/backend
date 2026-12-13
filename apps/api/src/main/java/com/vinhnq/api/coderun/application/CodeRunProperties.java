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
 * @param awsMaxQueued global cap on queued AWS lab jobs (CODE_AWS_MAX_QUEUED): they take 10 s to 4 min each on at most
 *     2 slots, so the queue stays short
 * @param awsQueueTimeout an AWS lab job still queued after this fails (longer than code runs: jobs are slower)
 */
@Validated
@ConfigurationProperties("app.code-runner")
public record CodeRunProperties(@Min(1) int perMinute, @Min(1) int perDay, @Min(1) int maxQueued,
		Duration runnerTimeout, Duration queueTimeout, DataSize maxSource, DataSize outputBytes, Duration retention,
		Integer awsMaxQueued, Duration awsQueueTimeout) {

	public CodeRunProperties {
		awsMaxQueued = awsMaxQueued == null || awsMaxQueued < 1 ? 8 : awsMaxQueued;
		awsQueueTimeout = awsQueueTimeout == null ? Duration.ofMinutes(10) : awsQueueTimeout;
		runnerTimeout = runnerTimeout == null ? Duration.ofSeconds(30) : runnerTimeout;
		queueTimeout = queueTimeout == null ? Duration.ofMinutes(3) : queueTimeout;
		maxSource = maxSource == null ? DataSize.ofKilobytes(32) : maxSource;
		outputBytes = outputBytes == null ? DataSize.ofKilobytes(64) : outputBytes;
		retention = retention == null ? Duration.ofDays(30) : retention;
	}

}
