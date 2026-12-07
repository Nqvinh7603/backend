package com.vinhnq.api.newsletter.domain;

import java.time.Instant;
import java.util.List;

/**
 * A campaign as the admin sees it. While SENDING, {@code pending}/{@code sent}/{@code failed} are live from the
 * outbox (rows go out under the bulk daily cap, so a big campaign spreads over days); once every row is final they are
 * frozen on the campaign row.
 *
 * @param title subject in Vietnamese (the post title for POST)
 * @param recipients mails queued when it started (members over the monthly cap are skipped)
 * @param note why it stopped (e.g. {@code offer_ended}), or null
 */
public record MailCampaign(long id, CampaignType type, CampaignStatus status, String name, String title,
		CampaignContent content, CampaignAudience audience, Long createdBy, String createdByEmail, Instant createdAt,
		Instant updatedAt, Instant scheduledAt, Instant startedAt, Instant finishedAt, Instant cancelledAt,
		int recipients, long pending, long sent, long failed, String note, String postSlug, String postUrl) {

	public MailCampaign withStats(long pending, long sent, long failed) {
		return new MailCampaign(id, type, status, name, title, content, audience, createdBy, createdByEmail, createdAt,
				updatedAt, scheduledAt, startedAt, finishedAt, cancelledAt, recipients, pending, sent, failed, note, postSlug,
				postUrl);
	}

	public record Page(List<MailCampaign> items, long total) {
	}

	/**
	 * What came of a campaign. No open tracking (privacy). Clicks are browsers that opened a button link
	 * ({@code ?ref=email-c<id>}, once per browser per day); unsubscribes and Pro orders are recipients who opted out or
	 * paid within 7 days of the start.
	 */
	public record Results(long clicks, long signups, long unsubscribes, long paidOrders, List<Failure> failures) {
	}

	public record Failure(String error, long count) {
	}

	/** Audience size now: {@code recipients} match, {@code overCap} of them already had this month's marketing mails. */
	public record AudienceCount(long recipients, long overCap) {
	}

	/** The source tag of this campaign's links and of its visits in the acquisition stats. */
	public static String ref(long id) {
		return "email-c" + id;
	}

}
