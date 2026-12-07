package com.vinhnq.api.newsletter.domain;

/**
 * What a campaign announces. {@link #mailKind()} is the outbox kind, {@link #capKind()} the {@code marketing_send}
 * kind (every type counts toward the monthly marketing cap).
 */
public enum CampaignType {

	/** A new post (the old newsletter). */
	POST("new_post", "newsletter"),

	/** The Pro offer running now; never to Pro members. */
	OFFER("offer", "offer"),

	/** Free-form: subject, short Markdown body, optional button (feature launches…). */
	ANNOUNCEMENT("announcement", "announcement");

	private final String mailKind;

	private final String capKind;

	CampaignType(String mailKind, String capKind) {
		this.mailKind = mailKind;
		this.capKind = capKind;
	}

	public String mailKind() {
		return mailKind;
	}

	public String capKind() {
		return capKind;
	}

}
