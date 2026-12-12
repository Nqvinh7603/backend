package com.vinhnq.api.duel.domain;

/** A duel error with a stable code the web shows a message for. {@code status}: the HTTP status. */
public class DuelException extends RuntimeException {

	public static final String UNAVAILABLE = "duel_unavailable";

	public static final String NOT_FOUND = "room_not_found";

	public static final String FULL = "room_full";

	public static final String CLOSED = "room_closed";

	public static final String NO_QUESTIONS = "no_questions";

	private final String code;

	private final int status;

	public DuelException(String code, int status, String message) {
		super(message);
		this.code = code;
		this.status = status;
	}

	public static DuelException unavailable() {
		return new DuelException(UNAVAILABLE, 503, "Quiz duels are paused for a moment; try again shortly");
	}

	public static DuelException notFound() {
		return new DuelException(NOT_FOUND, 404, "No such duel room (it may have expired)");
	}

	public static DuelException full() {
		return new DuelException(FULL, 409, "This room already has two players");
	}

	public static DuelException closed() {
		return new DuelException(CLOSED, 409, "This duel has already started or ended");
	}

	public String code() {
		return code;
	}

	public int status() {
		return status;
	}

}
