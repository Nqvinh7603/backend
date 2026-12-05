package com.vinhnq.api.board.domain;

import java.util.List;

/**
 * A board as plain data: what "Import from JSON" accepts and what the built-in templates are written as.
 * {@code {lists:[{title, cards:[{title, desc, labels:[names], due, checklist:[{t, done}]}]}]}}
 */
public record BoardImport(String title, String color, List<ImportList> lists) {

	public record ImportList(String title, List<ImportCard> cards) {
	}

	/** {@code due}: ISO date (2026-12-31) or null; label names are matched on the board, created when missing. */
	public record ImportCard(String title, String desc, List<String> labels, String due, List<ImportItem> checklist) {
	}

	public record ImportItem(String t, Boolean done) {
	}

}
