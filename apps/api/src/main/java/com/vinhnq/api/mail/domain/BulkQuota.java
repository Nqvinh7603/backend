package com.vinhnq.api.mail.domain;

/**
 * Study and marketing mail of the last 24 hours against the daily bulk cap, and what the provider still takes.
 *
 * @param campaigns campaign mails sent
 * @param study starter and review-reminder mails queued
 * @param otherAutomated re-engagement, weekly digest and trial-expiry offers queued
 * @param studyReserve part of the cap campaigns and offers never use, so study mail finds room on a campaign day
 * @param providerRoom mails the provider still accepts today, less the headroom kept for account and payment mail
 */
public record BulkQuota(long campaigns, long study, long otherAutomated, int dailyCap, int studyReserve,
		long providerRoom) {

	public BulkQuota {
		studyReserve = Math.min(studyReserve, dailyCap / 2);
	}

	public long sentLast24h() {
		return campaigns + study + otherAutomated;
	}

	/** Mails starter and review reminders may still queue: everything left. */
	public long studyRoom() {
		return Math.max(0, Math.min(dailyCap - sentLast24h(), providerRoom));
	}

	/** Mails everything else may still send: what is left above the study reserve. */
	public long remaining() {
		return Math.max(0, Math.min(dailyCap - sentLast24h(), providerRoom) - studyReserve);
	}

}
