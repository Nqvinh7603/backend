package com.vinhnq.api.pro.domain;

/** PENDING (waiting for the transfer) → PAID_CLAIMED (member says paid) → CONFIRMED; or EXPIRED / CANCELLED. */
public enum OrderStatus {

	PENDING, PAID_CLAIMED, CONFIRMED, EXPIRED, CANCELLED;

	public boolean isOpen() {
		return this == PENDING || this == PAID_CLAIMED;
	}

}
