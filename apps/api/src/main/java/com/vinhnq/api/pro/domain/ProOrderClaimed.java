package com.vinhnq.api.pro.domain;

/**
 * Raised when a member presses "I've paid" on an open order (in that transaction). The admin notice mail is sent from
 * it after the commit.
 */
public record ProOrderClaimed(long userId, String orderCode) {
}
