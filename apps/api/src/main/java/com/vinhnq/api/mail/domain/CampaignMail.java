package com.vinhnq.api.mail.domain;

import java.time.Instant;

/**
 * An offer or announcement campaign mail for one member, already in their language.
 *
 * @param body Markdown ({@link MailMarkdown}); may be blank when the offer box says it all
 * @param ctaUrl absolute link of the button (tagged {@code ?ref=email-c<id>}), or null for no button
 * @param offer the Pro offer box, or null
 */
public record CampaignMail(String subject, String heading, String body, String ctaUrl, String ctaLabel,
		Offer offer) {

	/**
	 * @param code voucher to type at checkout, or null for the launch promo (applied automatically)
	 * @param endsAt null = no end date
	 * @param daysLeft calendar days left counting today, null without an end date
	 */
	public record Offer(String code, String planName, int priceVnd, int regularVnd, Instant endsAt,
			Integer daysLeft) {
	}

}
