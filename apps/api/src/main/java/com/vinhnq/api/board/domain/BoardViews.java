package com.vinhnq.api.board.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** What the API returns for personal boards; lists and cards come ordered by rank. */
public final class BoardViews {

	private BoardViews() {
	}

	/**
	 * A board tile. Counts cover the cards the board shows: not archived and in a list that is not archived.
	 * {@code doneCount} counts cards marked done (the card's own "done" flag, not checklist progress);
	 * {@code overdueCount} counts open cards due before today and {@code nextDue} is the earliest due date from today
	 * on among open cards (null when none). "Today" is the Asia/Ho_Chi_Minh calendar day.
	 */
	public record BoardSummary(long id, String title, String color, boolean starred, boolean archived,
			Instant lastOpenedAt, Instant createdAt, int cardCount, int doneCount, LocalDate nextDue,
			int overdueCount) {
	}

	/** A card for the "Due soon" strip: open (not done), shown on an open board, due on or before today + days. */
	public record DueCard(long cardId, long boardId, String boardTitle, String boardColor, String title,
			LocalDate dueDate) {
	}

	/** One call loads a whole board (≤ 30 lists, ≤ 1000 cards), archived rows included and flagged. */
	public record BoardDetail(BoardSummary board, List<ListView> lists, List<CardSummary> cards, List<Label> labels) {
	}

	public record ListView(long id, String title, boolean archived) {
	}

	public record Label(long id, String name, String color) {
	}

	/** The front of a card: enough for the badges without loading the description, checklists or comments. */
	public record CardSummary(long id, long listId, String title, String cover, LocalDate startDate, LocalDate dueDate,
			boolean done, boolean archived, boolean hasDescription, int checkDone, int checkTotal, int comments,
			List<Long> labelIds, Instant createdAt) {
	}

	public record CardDetail(long id, long boardId, long listId, String listTitle, String title, String description,
			String cover, LocalDate startDate, LocalDate dueDate, boolean done, boolean archived, List<Long> labelIds,
			List<Checklist> checklists, List<Comment> comments, List<Activity> activity, Instant createdAt,
			Instant updatedAt) {
	}

	public record Checklist(long id, String title, boolean hideDone, List<ChecklistItem> items) {
	}

	public record ChecklistItem(long id, String text, boolean done) {
	}

	public record Comment(long id, String body, Instant createdAt, Instant updatedAt) {
	}

	/** {@code kind}: created, moved, moved_board, due, done, item_done, archived, restored, copied. */
	public record Activity(long id, String kind, Map<String, String> payload, Instant createdAt) {
	}

	public record SearchHit(long cardId, long boardId, String boardTitle, String boardColor, long listId,
			String listTitle, String title, boolean archived) {
	}

}
