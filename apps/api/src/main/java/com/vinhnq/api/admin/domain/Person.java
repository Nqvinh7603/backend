package com.vinhnq.api.admin.domain;

import java.time.Instant;
import java.time.LocalDate;

/**
 * One registered user with everything the people table shows: role, live Pro, newsletter opt-in and first source.
 *
 * @param lastActiveDay last day with learning activity (profile stats), null when never computed
 * @param signupSource first source (?ref= or referring site), null for accounts older than source tracking
 * @param pro live Pro, or null
 * @param marketingConsentAt consent to marketing email (null = not asked yet, or withdrawn: see
 * {@code marketingOptOutAt}); {@code marketingConsentSource} signup|prompt|settings
 * @param learned interview questions learned (profile stats), 0 when never computed
 * @param presenceAt last "online now" heartbeat (user_presence), null when never sent
 * @param online heartbeat within the last 2 minutes
 * @param notebooks notebooks ("Sổ tay") the member owns, 0 = none
 */
public record Person(long id, String email, String name, String avatarUrl, String role, long roleId, String roleName,
		int roleRank, String status, Instant createdAt, Instant lastLoginAt, LocalDate lastActiveDay,
		boolean newsletter, String signupSource, Pro pro, Instant marketingConsentAt, String marketingConsentSource,
		Instant marketingOptOutAt, int learned, Instant presenceAt, boolean online, int notebooks) {

	/**
	 * @param source where the Pro running today came from: PAYMENT, INVITE, REFERRAL, MANUAL (granted by an admin) or REQUEST
	 * (an approved "request Pro")
	 * @param expiresAt end of the last stacked period (exclusive; the last day is {@code expiresAt - 1s} in Vietnam),
	 * null = no end
	 * @param primarySource highest-ranked source among the live periods: PAYMENT > MANUAL, INVITE > REFERRAL,
	 * CONTRIBUTION > other
	 * @param paid one live period is a PAYMENT
	 * @param tier tier of the period running today: PRO or MAX (Pro left over is frozen behind a running Max)
	 * @param tierExpiresAt end of the running tier's live periods (Max: when Max ends and frozen Pro resumes), null = no
	 * end
	 */
	public record Pro(String source, Instant expiresAt, String primarySource, boolean paid, String tier,
			Instant tierExpiresAt) {

		public Pro(String source, Instant expiresAt, String primarySource, boolean paid) {
			this(source, expiresAt, primarySource, paid, "PRO", expiresAt);
		}

	}

}
