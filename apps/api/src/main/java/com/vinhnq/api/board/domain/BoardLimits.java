package com.vinhnq.api.board.domain;

import java.util.List;
import java.util.Set;

/** Caps and allowed values of the personal boards, checked by the application under a lock on the board row. */
public final class BoardLimits {

	public static final int BOARDS_PER_USER = 20;

	public static final int LISTS_PER_BOARD = 30;

	public static final int CARDS_PER_BOARD = 1000;

	public static final int LABELS_PER_BOARD = 50;

	public static final int CHECKLISTS_PER_CARD = 10;

	public static final int CHECKLIST_ITEMS_PER_CARD = 50;

	public static final int COMMENTS_PER_CARD = 200;

	/** Activity rows kept per card (older ones are pruned on insert); the card dialog shows the newest 50. */
	public static final int ACTIVITY_KEPT = 200;

	public static final int ACTIVITY_SHOWN = 50;

	public static final int TITLE_MAX = 100;

	public static final int CARD_TITLE_MAX = 200;

	public static final int DESCRIPTION_MAX = 10_000;

	public static final int LABEL_NAME_MAX = 40;

	public static final int ITEM_MAX = 300;

	public static final int COMMENT_MAX = 5000;

	public static final int SEARCH_RESULTS = 20;

	/** "Due soon" strip: window in days and number of cards (defaults, and the most a caller may ask for). */
	public static final int DUE_DAYS_DEFAULT = 7;

	public static final int DUE_DAYS_MAX = 30;

	public static final int DUE_LIMIT_DEFAULT = 4;

	public static final int DUE_LIMIT_MAX = 20;

	/** Board backgrounds: names of design tokens the web app maps to colours. */
	public static final Set<String> BOARD_COLORS = Set.of("blue", "sky", "teal", "green", "lime", "orange", "red", "pink",
			"purple", "slate");

	/** Label colours and card covers, in the order new imported labels take them. */
	public static final List<String> LABEL_COLORS = List.of("green", "yellow", "orange", "red", "purple", "blue", "sky",
			"lime", "pink", "slate");

	private BoardLimits() {
	}

}
