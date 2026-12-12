package com.vinhnq.api.duel.domain;

/**
 * WAITING (host alone, or both joined but not both connected yet) → COUNTDOWN → (QUESTION → REVEAL) × n → FINISHED.
 * CANCELLED: expired before it started, hit the 30-minute cap, or both players left mid-game.
 */
public enum DuelPhase {

	WAITING, COUNTDOWN, QUESTION, REVEAL, FINISHED, CANCELLED;

	public boolean live() {
		return this == COUNTDOWN || this == QUESTION || this == REVEAL;
	}

	public boolean over() {
		return this == FINISHED || this == CANCELLED;
	}

}
