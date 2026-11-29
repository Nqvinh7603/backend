package com.vinhnq.api.coderun.domain;

/** Refusals of a new run (mapped to an HTTP status with a Retry-After by the web layer), and a locked solution. */
public sealed class CodeRunException extends RuntimeException {

	private final long retryAfterSeconds;

	CodeRunException(String message, long retryAfterSeconds) {
		super(message);
		this.retryAfterSeconds = Math.max(1, retryAfterSeconds);
	}

	public long retryAfterSeconds() {
		return retryAfterSeconds;
	}

	/** Per-user limits (runs per minute / per day / one at a time) or the global queue is full: 429. */
	public static final class RateLimited extends CodeRunException {

		private final String reason;

		public RateLimited(String reason, String message, long retryAfterSeconds) {
			super(message, retryAfterSeconds);
			this.reason = reason;
		}

		public String reason() {
			return reason;
		}

	}

	/** No runner has sent a heartbeat recently: 503 rather than a job that would wait forever. */
	public static final class RunnerUnavailable extends CodeRunException {

		public RunnerUnavailable() {
			super("The code runner is offline, try again later", 30);
		}

	}

	/** The reference solution is still locked for this member: 403 solution_locked (no Retry-After). */
	public static final class SolutionLocked extends CodeRunException {

		private final int failedSubmitsNeeded;

		public SolutionLocked(int failedSubmitsNeeded) {
			super("Solve the exercise or fail " + failedSubmitsNeeded + " submissions first", 1);
			this.failedSubmitsNeeded = failedSubmitsNeeded;
		}

		public int failedSubmitsNeeded() {
			return failedSubmitsNeeded;
		}

	}

}
