package com.pay.infra.retry;

import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Lab runtime: the same contract as Spring Retry's {@code RetryTemplate}. {@link #execute} runs the callback; when it
 * throws one of the {@code retryOn} exceptions and attempts are left, it waits (exponential backoff) and runs the
 * whole callback again, from the top. Anything else, or the last failure, is rethrown. Read-only: the policy
 * (attempts, backoff, which exceptions) is configured by the platform team in PaymentApplication.
 */
public class RetryTemplate {

	/** The work to retry; {@code attempt} starts at 1. */
	@FunctionalInterface
	public interface RetryCallback<T> {

		T doWithRetry(int attempt);

	}

	private final int maxAttempts;

	private final long initialBackoffMs;

	private final int multiplier;

	private final List<Class<? extends RuntimeException>> retryOn;

	private final AtomicInteger retries = new AtomicInteger();

	public RetryTemplate(int maxAttempts, long initialBackoffMs, int multiplier,
			List<Class<? extends RuntimeException>> retryOn) {
		this.maxAttempts = maxAttempts;
		this.initialBackoffMs = initialBackoffMs;
		this.multiplier = multiplier;
		this.retryOn = List.copyOf(retryOn);
	}

	public <T> T execute(String operation, RetryCallback<T> callback) {
		long backoffMs = initialBackoffMs;
		for (int attempt = 1;; attempt++) {
			try {
				return callback.doWithRetry(attempt);
			}
			catch (RuntimeException e) {
				if (attempt >= maxAttempts || !retryable(e)) {
					throw e;
				}
				// log.warn("Retrying {} attempt {}/{} after {} (backoff {}ms)", operation, attempt + 1, maxAttempts, ...)
				retries.incrementAndGet();
				sleep(backoffMs);
				backoffMs *= multiplier;
			}
		}
	}

	/** Retries performed so far (Micrometer counter {@code retry.attempts} in production). */
	public int retries() {
		return retries.get();
	}

	private boolean retryable(RuntimeException e) {
		return retryOn.stream().anyMatch(type -> type.isInstance(e));
	}

	private static void sleep(long ms) {
		try {
			Thread.sleep(ms);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException("Interrupted during retry backoff", e);
		}
	}

}
