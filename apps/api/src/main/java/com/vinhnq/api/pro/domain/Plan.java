package com.vinhnq.api.pro.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Instant;

/**
 * A paid plan (price in whole VND). {@code lifetime}: Pro with no end date; {@code months} is then a placeholder kept
 * for older readers and never used. {@code nextPriceVnd} becomes the price at {@code nextPriceFrom} (both null = no
 * change scheduled); {@code availableFrom}: not sold before that instant (null = always). Read through
 * {@link #asOf(Instant)}, so the switch happens by the clock, with no deploy.
 */
public record Plan(String code, String nameVi, String nameEn, int priceVnd, int months, boolean active,
		boolean lifetime, Instant availableFrom, Integer nextPriceVnd, Instant nextPriceFrom) {

	/** This plan as it is sold at {@code at}: a scheduled price whose time has come is the price. */
	public Plan asOf(Instant at) {
		if (nextPriceFrom == null || nextPriceVnd == null || at.isBefore(nextPriceFrom)) {
			return this;
		}
		return new Plan(code, nameVi, nameEn, nextPriceVnd, months, active, lifetime, availableFrom, null, null);
	}

	/** Active and past its first day of sale. */
	public boolean onSale(Instant at) {
		return active && (availableFrom == null || !at.isBefore(availableFrom));
	}

	public static final int MIN_PRICE = 1000;

	public static final int MAX_PRICE = 10_000_000;

	public String name(String locale) {
		return "en".equals(locale) ? nameEn : nameVi;
	}

	public static void validate(String nameVi, String nameEn, int priceVnd, int months) {
		if (nameVi == null || nameVi.isBlank() || nameVi.length() > 80 || nameEn == null || nameEn.isBlank()
				|| nameEn.length() > 80) {
			throw new InvalidInputException("Plan names are required (at most 80 characters)");
		}
		if (priceVnd < MIN_PRICE || priceVnd > MAX_PRICE) {
			throw new InvalidInputException("priceVnd must be between " + MIN_PRICE + " and " + MAX_PRICE);
		}
		if (months < 1 || months > 36) {
			throw new InvalidInputException("months must be between 1 and 36");
		}
	}

}
