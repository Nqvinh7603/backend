package com.vinhnq.api.pro.domain;

import java.time.Instant;

/** A bank-transfer order; {@code code} is the transfer memo. The amount is fixed when the order is created. */
public record PaymentOrder(long id, String code, long userId, String planCode, int amountVnd, int regularVnd,
		int months, boolean promo, OrderStatus status, Instant createdAt, Instant expiresAt, Instant claimedAt,
		Instant confirmedAt, Long confirmedBy, Instant cancelledAt, String cancelReason, String providerRef) {
}
