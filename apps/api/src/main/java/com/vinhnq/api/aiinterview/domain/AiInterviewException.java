package com.vinhnq.api.aiinterview.domain;

/**
 * A rule of the AI interview refused the request. {@code code} is the stable ProblemDetail {@code error}: 429
 * {@code ai_quota} (today's graded answers used) / {@code ai_rate_limited} (one call per few seconds), 403
 * {@code pro_required} (follow-up answers or a Pro question on Free), 503 {@code ai_paused} (kill switch, the day's or the month's
 * budget reached) / {@code ai_not_configured} (no API key), 422 {@code ai_refused} (the
 * model declined; nothing charged), 502 {@code ai_failed} (API error or unusable reply; nothing charged), 409
 * {@code ai_answered}.
 */
public class AiInterviewException extends RuntimeException {

	private final int status;

	private final String code;

	public AiInterviewException(int status, String code, String message) {
		super(message);
		this.status = status;
		this.code = code;
	}

	public int status() {
		return status;
	}

	public String code() {
		return code;
	}

	public static AiInterviewException quota(int limit) {
		return new AiInterviewException(429, "ai_quota", "Today's " + limit + " graded answers are used");
	}

	/** "Hỏi Otto": today's chat messages are used (429 {@code otto_quota}). */
	public static AiInterviewException chatQuota(int limit) {
		return new AiInterviewException(429, "otto_quota", "Today's " + limit + " questions to Otto are used");
	}

	public static AiInterviewException followUpNeedsPro() {
		return new AiInterviewException(403, "pro_required", "Answering the follow-up question needs Pro");
	}

	/** A Free member asked to grade a Pro question (its reference must not reach the model for them). */
	public static AiInterviewException questionNeedsPro() {
		return new AiInterviewException(403, "pro_required", "Grading this question needs Pro");
	}

	/** A Max-only question (access max) for a Pro member who does not read those. */
	public static AiInterviewException questionNeedsMax() {
		return new AiInterviewException(403, "max_required", "Grading this question needs Pro Max");
	}

	public static AiInterviewException rateLimited() {
		return new AiInterviewException(429, "ai_rate_limited", "Your last message is still being handled or was just sent; wait a moment and try again");
	}

	public static AiInterviewException paused() {
		return new AiInterviewException(503, "ai_paused", "AI grading is paused for now; the rest of the site works");
	}

	public static AiInterviewException notConfigured() {
		return new AiInterviewException(503, "ai_not_configured", "AI grading is not set up yet");
	}

	public static AiInterviewException refused() {
		return new AiInterviewException(422, "ai_refused",
				"The grader could not grade this answer; try rewording it. Nothing was counted.");
	}

	public static AiInterviewException failed() {
		return new AiInterviewException(502, "ai_failed", "Grading failed; try again in a moment. Nothing was counted.");
	}

}
