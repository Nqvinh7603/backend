package com.vinhnq.api.mail.domain;

/** Outbox rows of one bulk campaign by status. */
public record DeliveryStats(long pending, long sent, long failed) {

	public static final DeliveryStats NONE = new DeliveryStats(0, 0, 0);

	public boolean isFinished() {
		return pending == 0;
	}

}
