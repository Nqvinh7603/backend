package com.vinhnq.api.pro.domain;

/**
 * How far the buyer of an order got at checkout (11/12/2026). Checkout creates the order as soon as a member opens
 * /me/pro, so a PENDING order alone says nothing about intent: {@code OPENED} only opened the page, {@code QR} saw the
 * VietQR, {@code COPIED} copied the memo / amount / account (or left the page after copying), {@code CLAIMED} pressed
 * "Tôi đã chuyển" (claimedAt set). Derived from the buyer's checkout funnel events within the order's lifetime.
 */
public enum IntentStage {

	OPENED, QR, COPIED, CLAIMED;

	/** From the rank 0..3 the repositories compute in SQL. */
	public static IntentStage ofRank(int rank) {
		return values()[Math.clamp(rank, 0, 3)];
	}

	/** Copied payment details or claimed the transfer: worth a "Nhắc đơn" mail and counted as waiting. */
	public boolean showsIntent() {
		return this == COPIED || this == CLAIMED;
	}

	/** Saw the QR or further: an admin may send the one "Nhắc đơn" mail (owner, 15/12/2026; only opening the page is not enough). */
	public boolean canNudge() {
		return this != OPENED;
	}

}
