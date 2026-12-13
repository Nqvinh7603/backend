package com.vinhnq.api.aiinterview.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * What the admin panel shows per member (analytics.read): the AI interview sessions with who ran them, one session's
 * questions with per-call tokens and cost, and per-member usage counts. "Hỏi Otto" appears only as counts and cost per
 * member: its message text is never joined to an account.
 */
public final class AiAdminView {

	private AiAdminView() {
	}

	/** Session status in the list: in progress, finished, or deleted by the member (content gone). */
	public enum Status {

		IN_PROGRESS, FINISHED, DELETED

	}

	/** Order of the per-member list: highest cost in the range first, or most recently used first. */
	public enum MemberSort {

		COST, RECENT

	}

	/**
	 * Filters shared by both lists. {@code from} / {@code to}: Vietnam days, inclusive (null = open). {@code tier}:
	 * FREE, PRO, MAX or null. {@code query}: email or name contains. {@code status}: sessions only.
	 */
	public record Filter(LocalDate from, LocalDate to, String tier, String query, Status status) {
	}

	/**
	 * One session row. {@code questions} and {@code average} are null for a deleted session (its items are gone);
	 * {@code answered} then comes from the call log.
	 */
	public record SessionRow(long id, long userId, String email, String name, String tier, String lang, String level,
			String topic, Instant createdAt, Instant finishedAt, Status status, Integer questions, int answered,
			Double average, BigDecimal costUsd, int calls) {
	}

	public record SessionPage(List<SessionRow> items, long total) {
	}

	/** One Claude call of a question: kind ANSWER or FOLLOW, outcome, tokens and cost. */
	public record Call(long id, String kind, String outcome, String model, int inputTokens, int outputTokens,
			int cacheWriteTokens, int cacheReadTokens, BigDecimal costUsd, Instant createdAt) {
	}

	/** One question with the member's answers and grading (null until answered) and the calls it took. */
	public record Item(int position, String slug, String topic, String title, String answer, Grade grade,
			String followAnswer, Grade followGrade, Instant answeredAt, List<Call> calls) {
	}

	/**
	 * A session in full. For a deleted session {@code items} is empty and {@code calls} still lists what it cost
	 * (tokens and cost only, by question position).
	 */
	public record SessionDetail(SessionRow session, List<Item> items, List<PositionedCall> calls) {
	}

	public record PositionedCall(Integer position, Call call) {
	}

	/**
	 * One member's usage. Counts are Claude calls answered OK; {@code tier} is the tier at their latest call;
	 * {@code costUsd} is over the filter range (the last 30 days by default).
	 */
	public record MemberRow(long userId, String email, String name, String tier, int answersToday, int answers7d,
			int answers30d, int ottoToday, int otto7d, int otto30d, BigDecimal costUsd, BigDecimal interviewCostUsd,
			BigDecimal ottoCostUsd, Instant lastUsedAt) {
	}

	public record MemberPage(List<MemberRow> items, long total, LocalDate from, LocalDate to) {
	}

}
