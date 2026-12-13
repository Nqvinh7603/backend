package com.vinhnq.api.admin.domain;

import java.time.Instant;
import java.util.List;

/**
 * Everything at the top of the admin Email screen, read in one call.
 *
 * @param quota provider usage (all mail) and the bulk cap
 * @param automations one row per automated mail, in display order
 * @param audience who may receive consent-based mail
 */
public record EmailOverview(Quota quota, List<Automation> automations, Audience audience) {

	/**
	 * Sent mail by Vietnam calendar day and month, split by kind (marketing = consent-based mail).
	 *
	 * @param bulkUsed newsletter mails sent plus re-engagement and review reminders queued in the last 24 hours, the
	 * three things the bulk daily cap holds back
	 * @param pending rows still waiting in the outbox
	 */
	public record Quota(Usage today, Usage month, int dailyLimit, int monthlyLimit, long bulkUsed, int bulkCap,
			long pending) {
	}

	public record Usage(long transactional, long marketing) {

		public long total() {
			return transactional + marketing;
		}

	}

	/**
	 * @param mode TOGGLEABLE, MANUAL (newsletter) or REQUIRED (always sent)
	 * @param lastSentAt newest delivery still in the outbox (rows are kept 40 days), null if none
	 */
	public record Automation(String key, String mode, boolean enabled, boolean marketing, List<String> kinds,
			long sentToday, long sent7d, long failed7d, Instant lastSentAt) {
	}

	/**
	 * @param active members whose account is active (the base of the consent rate)
	 * @param consentRate consented active members / active members, 0 when there are none
	 * @param sources7d current consents given in the last 7 days, by source
	 * @param sources30d the same for the last 30 days
	 * @param weekly new consents per Vietnam week (Monday start), oldest first, eight weeks ending this week
	 */
	public record Audience(long consented, long optedOut, long newThisWeek, long active, double consentRate,
			List<SourceCount> sources, List<SourceCount> sources7d, List<SourceCount> sources30d,
			List<WeekCount> weekly) {
	}

	public record SourceCount(String source, long count) {
	}

	public record WeekCount(java.time.LocalDate weekStart, long count) {
	}

}
