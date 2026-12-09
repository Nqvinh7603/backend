package com.vinhnq.api.admin.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * Read-only activity summary of one account for the owner (support, abuse). Aggregates only: no password hash, token,
 * IP / user-agent / session hash, session id, IDE token, and no board or card content (personal notes), only counts.
 * Every list is capped (see the {@code *_LIMIT} constants).
 */
public record PersonDetail(Account account, Onboarding onboarding, Interview interview, Code code,
		List<TrialUse> trial, Saved saved, Boards boards, List<FunnelEvent> funnel, Payments payments,
		List<ActiveDay> activity) {

	public static final int VIEWS_LIMIT = 10;

	public static final int CODE_LIMIT = 5;

	public static final int SAVED_LIMIT = 5;

	public static final int FUNNEL_LIMIT = 10;

	public static final int ORDERS_LIMIT = 10;

	public static final int REQUESTS_LIMIT = 5;

	public static final int ENTITLEMENTS_LIMIT = 20;

	public static final int ACTIVITY_DAYS = 14;

	/**
	 * @param lastSeenAt latest spring_session last_access_time of the account, null without a live session
	 * @param signup first source (signup_source), null for accounts older than source tracking
	 * @param lastImpersonatedAt latest {@code impersonation.start} on this account (audit_log), null if never
	 * @param presenceAt last "online now" heartbeat (user_presence), null when never sent
	 * @param online heartbeat within the last 2 minutes
	 */
	public record Account(long id, String email, String name, String avatarUrl, String role, String roleName,
			String status, Instant createdAt, Instant lastLoginAt, Instant lastSeenAt, boolean newsletter, Auth auth,
			Person.Pro pro, Signup signup, Instant lastImpersonatedAt, Instant presenceAt, boolean online) {
	}

	/**
	 * @param google signs in with Google (the email is verified by Google)
	 * @param password has an email + password credential
	 * @param passwordVerified the password account clicked its email link
	 * @param github linked GitHub login (user_identity), null when none
	 * @param githubLinkedAt when that GitHub account was linked
	 */
	public record Auth(boolean google, boolean password, boolean passwordVerified, String github,
			Instant githubLinkedAt) {
	}

	/** @param source first-touch source (?ref= or referring site, cookie sr_src); recordedAt = first signed-in request */
	public record Signup(String source, Instant recordedAt) {
	}

	/** The three checklist steps, null when not done. Null as a whole when the member never had a checklist. */
	public record Onboarding(Instant answerAt, Instant codeAt, Instant simulationAt, Instant completedAt,
			Instant dismissedAt) {
	}

	/**
	 * @param learnedCards interview cards (kb-*) with a Leitner schedule in the synced progress
	 * @param dueCards of those, due now
	 */
	public record Interview(int learnedCards, int dueCards, List<QuestionView> recentViews) {
	}

	/** One Pro answer opened on one day (all sessions of that day summed). */
	public record QuestionView(String question, String title, LocalDate day, int hits) {
	}

	public record Code(int exercises, int solved, List<Exercise> recent) {
	}

	public record Exercise(String exercise, int runs, int submits, Instant solvedAt, Instant lastAt) {
	}

	/** Pro trial uses of one kind (ANSWER, CODE, MOCK, MOCK_ANSWER): today and the last 7 Vietnam days. */
	public record TrialUse(String kind, int today, int week) {
	}

	public record Saved(int count, List<SavedItem> recent) {
	}

	/** @param type post or question; title null when the catalog does not know the slug */
	public record SavedItem(String type, String slug, String title, Instant savedAt) {
	}

	/** Counts only: board and card content are personal notes and never leave the boards module. */
	public record Boards(int boards, int cards) {
	}

	public record FunnelEvent(LocalDate day, String event, String detail, Instant at) {
	}

	/** @param entitlements every Pro period, live or past, newest start first */
	public record Payments(List<Order> orders, List<ProRequest> requests, Referral referral,
			List<Grant> entitlements) {
	}

	/**
	 * One Pro period.
	 * @param source PAYMENT, MANUAL, INVITE, REFERRAL or CONTRIBUTION
	 * @param expiresAt exclusive end, null = no end
	 * @param active not revoked, started and not over
	 * @param grantedBy the admin who granted or confirmed it, null for automatic grants
	 * @param note the admin note (or the system's note for automatic grants)
	 * @param plan PRO or MAX
	 */
	public record Grant(long id, String source, Instant startsAt, Instant expiresAt, boolean active,
			Instant revokedAt, Inviter grantedBy, String note, Long orderId, String plan) {
	}

	public record Order(String code, String plan, int amountVnd, String status, Instant createdAt,
			Instant confirmedAt, Instant cancelledAt) {
	}

	public record ProRequest(long id, String status, Instant createdAt, Instant decidedAt) {
	}

	/** @param invitedBy who referred this account, null when nobody */
	public record Referral(Inviter invitedBy, String referralStatus, int invites, int rewarded) {
	}

	public record Inviter(long id, String name, String email) {
	}

	/** @param count activity rows of that Vietnam day across progress, Pro views, trial, code and funnel */
	public record ActiveDay(LocalDate day, int count) {
	}

}
