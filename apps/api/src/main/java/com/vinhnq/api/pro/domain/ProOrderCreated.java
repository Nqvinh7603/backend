package com.vinhnq.api.pro.domain;

/** A new payment order was opened (not when the open one of the same plan is returned again), in that transaction. */
public record ProOrderCreated(long userId, String orderCode, String planCode, boolean promo) {
}
