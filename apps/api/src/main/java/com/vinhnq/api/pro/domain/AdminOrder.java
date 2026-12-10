package com.vinhnq.api.pro.domain;

import java.time.Instant;

/** An order row of the admin screens; {@code nudgedAt}: when an admin sent the one "Nhắc đơn" mail (null = never). */
public record AdminOrder(PaymentOrder order, UserRef user, Instant nudgedAt) {

	public AdminOrder(PaymentOrder order, UserRef user) {
		this(order, user, null);
	}

}
