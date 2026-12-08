package com.vinhnq.api.pro.domain;

/** A member redeemed a gift code, unlocked its Pro, or let the reservation expire; published in that transaction. */
public record ProGiftChanged(long userId, String code, Change change) {

	public enum Change {

		REDEEMED, UNLOCKED, EXPIRED

	}

}
