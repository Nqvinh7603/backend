package com.vinhnq.api.newsletter.domain;

/**
 * DRAFT → (SCHEDULED →) SENDING → SENT; DRAFT, SCHEDULED and SENDING can become CANCELLED (a sending one keeps what
 * already went out, its waiting rows are dropped).
 */
public enum CampaignStatus {

	DRAFT, SCHEDULED, SENDING, SENT, CANCELLED;

	public boolean editable() {
		return this == DRAFT || this == SCHEDULED;
	}

	public boolean cancellable() {
		return this == DRAFT || this == SCHEDULED || this == SENDING;
	}

}
