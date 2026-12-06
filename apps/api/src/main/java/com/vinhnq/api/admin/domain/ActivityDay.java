package com.vinhnq.api.admin.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * What members did on one Vietnam day (admin "Hoạt động"). Sources, all server-side:
 * <ul>
 * <li>questions, posts, mocks: the synced progress document (user_progress.data, {@code days[<day>]}: cards answered,
 * posts marked learned, mock-interview answers), counted by the learner's own calendar day; only members who sync
 * (signed in) are seen. Mocks also count today's Pro-trial mock (pro_trial_use MOCK), whichever is larger.</li>
 * <li>codeRuns, codeSubmits: code_job rows created that day (kept 30 days, older days show 0).</li>
 * <li>challenges: daily_challenge_done for that day.</li>
 * <li>checkouts: funnel_event checkout_opened (once per member and day).</li>
 * <li>orders / paid: payment_order created / confirmed that day.</li>
 * <li>Also counted as "active" without a column: other funnel events (sign-up, upsell, welcome...), Pro-trial uses,
 * Pro answers opened (question_view), sign-in (app_user.last_login_at, only the latest one is stored).</li>
 * </ul>
 * Staff (OWNER, ADMIN) are left out, like the funnel.
 */
public final class ActivityDay {

	private ActivityDay() {
	}

	/** One member's day. {@code score} is the sum of the counts: the sort key. Times are within the day or null. */
	public record Row(long id, String name, String email, String avatarUrl, Instant joinedAt, boolean pro,
			int questions, int posts, int codeRuns, int codeSubmits, int mocks, int challenges, int checkouts,
			int orders, int paid, Instant firstAt, Instant lastAt, int score) {
	}

	/** Totals of the day. {@code checkouts} counts guests too (funnel subjects); orders are every order of the day. */
	public record Kpis(int activeMembers, int signups, int questions, int posts, int codeRuns, int codeSubmits,
			int mocks, int challenges, int checkouts, int ordersCreated, int ordersPaid) {
	}

	/** @param next keyset cursor {@code <score>:<id>} of the following page, null on the last page */
	public record Page(LocalDate day, Instant from, Instant to, Kpis kpis, List<Row> items, String next) {
	}

	/** Keyset position: rows after it have a lower score, or the same score and a lower id. */
	public record Cursor(int score, long id) {
	}

}
