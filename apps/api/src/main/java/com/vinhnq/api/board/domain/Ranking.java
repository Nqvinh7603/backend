package com.vinhnq.api.board.domain;

/**
 * Fractional ranks: every row of a parent (boards of a member, lists of a board, cards of a list, checklists of a card,
 * items of a checklist) has a {@code double} position, and a move writes only the moved row, at the midpoint of its new
 * neighbours. Halving 1024 leaves ~50 moves into the same gap before {@link #MIN_GAP}; then the parent is renumbered
 * (1024, 2048, …, order kept) and the slot computed again.
 */
public final class Ranking {

	public static final double STEP = 1024;

	public static final double MIN_GAP = 1e-6;

	private Ranking() {
	}

	/**
	 * The rank for a slot between {@code before} and {@code after} (either null at an end of the parent), or
	 * {@link Double#NaN} when the two are too close and the parent has to be renumbered first.
	 */
	public static double between(Double before, Double after) {
		if (before == null && after == null) {
			return STEP;
		}
		if (before == null) {
			return after - STEP;
		}
		if (after == null) {
			return before + STEP;
		}
		if (after - before < MIN_GAP) {
			return Double.NaN;
		}
		return before + (after - before) / 2;
	}

}
