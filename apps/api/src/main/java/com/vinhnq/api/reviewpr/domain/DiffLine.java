package com.vinhnq.api.reviewpr.domain;

/**
 * One row of a unified diff. {@code oldLine}/{@code newLine} are 1-based (null on the side the line does not exist);
 * a {@link Kind#GAP} row stands for {@code skipped} unchanged lines left out between two hunks.
 */
public record DiffLine(Kind kind, Integer oldLine, Integer newLine, String text, int skipped) {

	public enum Kind {

		CONTEXT, ADD, DEL, GAP

	}

	static DiffLine context(int oldLine, int newLine, String text) {
		return new DiffLine(Kind.CONTEXT, oldLine, newLine, text, 0);
	}

	static DiffLine add(int newLine, String text) {
		return new DiffLine(Kind.ADD, null, newLine, text, 0);
	}

	static DiffLine del(int oldLine, String text) {
		return new DiffLine(Kind.DEL, oldLine, null, text, 0);
	}

	static DiffLine gap(int skipped) {
		return new DiffLine(Kind.GAP, null, null, "", skipped);
	}

}
