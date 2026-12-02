package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * Raised once when a payment order is confirmed (by an admin or the bank webhook), in that transaction. The
 * "payment received" mail is sent from it after the commit, so a mail problem can never undo a confirmed payment.
 * {@code periodEnd} is the end of the member's whole Pro period after this order (null = no end).
 */
public record ProOrderPaid(long userId, String orderCode, Instant periodEnd) {
}
