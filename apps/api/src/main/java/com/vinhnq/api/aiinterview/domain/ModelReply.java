package com.vinhnq.api.aiinterview.domain;

/**
 * What one grading call returned. {@code json}: the text of the reply when {@code outcome} is OK. {@code usage}: every
 * attempt's tokens (billed even on a refusal or a truncated reply). {@code refusalCategory}: informational only.
 */
public record ModelReply(Outcome outcome, String json, TokenUsage usage, String refusalCategory, String model) {

	public enum Outcome {

		/** A complete reply. */
		OK,
		/** {@code stop_reason: refusal} (after any server-side fallback). */
		REFUSED,
		/** {@code stop_reason: max_tokens} or another stop that leaves no usable JSON. */
		TRUNCATED,
		/** The reply text was not valid JSON for the schema (set by the parser, not the client). */
		INVALID,
		/** The call threw (network, 5xx after the SDK's retries, 4xx). */
		FAILED

	}

	public static ModelReply failed(String model) {
		return new ModelReply(Outcome.FAILED, null, TokenUsage.NONE, null, model);
	}

}
