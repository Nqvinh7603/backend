package com.vinhnq.api.pro.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Instant;

/**
 * A paid plan (price in whole VND). It lasts {@code months} or, when {@code days} > 0, that many days ({@code months}
 * is then 0). {@code lifetime}: Pro with no end date; {@code months} is then a placeholder kept for older readers and
 * never used. {@code nextPriceVnd} becomes the price at {@code nextPriceFrom} (both null = no
 * change scheduled); {@code availableFrom}: not sold before that instant (null = always); {@code availableUntil}: not
 * sold from that instant on (null = no end). Read through {@link #asOf(Instant)}, so the switch happens by the clock,
 * with no deploy.
 */
public record Plan(String code, String nameVi, String nameEn, int priceVnd, int months, int days, boolean active,
		boolean lifetime, Instant availableFrom, Integer nextPriceVnd, Instant nextPriceFrom, PlanTier tier,
		String notebook, String course, Instant availableUntil) {

	/**
	 * A notebook plan. {@code course} (null here) marks a course plan: it sells that course for good (the course module
	 * keeps who owns it), never Pro / Max time; like a notebook plan its {@code tier} is PRO only for older readers.
	 */
	public Plan(String code, String nameVi, String nameEn, int priceVnd, int months, int days, boolean active,
			boolean lifetime, Instant availableFrom, Integer nextPriceVnd, Instant nextPriceFrom, PlanTier tier,
			String notebook) {
		this(code, nameVi, nameEn, priceVnd, months, days, active, lifetime, availableFrom, nextPriceVnd, nextPriceFrom,
				tier, notebook, null, null);
	}

	/**
	 * A Pro or Max plan. {@code notebook} (any other constructor: null) marks a notebook plan ({@link Notebook}): it
	 * sells that notebook ({@link Notebook#ALL}: every one) for good, never Pro / Max time; its {@code tier} is PRO
	 * only for older readers of the row.
	 */
	public Plan(String code, String nameVi, String nameEn, int priceVnd, int months, int days, boolean active,
			boolean lifetime, Instant availableFrom, Integer nextPriceVnd, Instant nextPriceFrom, PlanTier tier) {
		this(code, nameVi, nameEn, priceVnd, months, days, active, lifetime, availableFrom, nextPriceVnd, nextPriceFrom,
				tier, null);
	}

	/** A Pro plan (every plan before Max). */
	public Plan(String code, String nameVi, String nameEn, int priceVnd, int months, int days, boolean active,
			boolean lifetime, Instant availableFrom, Integer nextPriceVnd, Instant nextPriceFrom) {
		this(code, nameVi, nameEn, priceVnd, months, days, active, lifetime, availableFrom, nextPriceVnd, nextPriceFrom,
				PlanTier.PRO);
	}

	/** This plan as it is sold at {@code at}: a scheduled price whose time has come is the price. */
	public Plan asOf(Instant at) {
		if (nextPriceFrom == null || nextPriceVnd == null || at.isBefore(nextPriceFrom)) {
			return this;
		}
		return new Plan(code, nameVi, nameEn, nextPriceVnd, months, days, active, lifetime, availableFrom, null, null,
				tier, notebook, course, availableUntil);
	}

	public boolean isMax() {
		return tier == PlanTier.MAX && notebook == null && course == null;
	}

	/** Sells notebooks ({@link Notebook}), not Pro / Max time. */
	public boolean isNotebook() {
		return notebook != null;
	}

	/** Sells a course, not Pro / Max time. */
	public boolean isCourse() {
		return course != null;
	}

	/** Sells Pro time (not Max, not a notebook, not a course). */
	public boolean isPro() {
		return tier == PlanTier.PRO && notebook == null && course == null;
	}

	/** The combo Pro 3 months + every notebook ({@link ProCombo}): a notebook plan that also grants Pro time. */
	public boolean isCombo() {
		return notebook != null && ProCombo.is(code);
	}

	/** PRO, MAX, NOTEBOOK, COMBO or COURSE: what the API shows as the plan's kind. */
	public String kind() {
		return course != null ? "COURSE" : isCombo() ? "COMBO" : notebook != null ? "NOTEBOOK" : tier.name();
	}

	/**
	 * Lasts a number of days ({@code days}), not months. Such a plan is never covered by a voucher that does not name
	 * it, and never gets the launch bonus.
	 */
	public boolean dayBased() {
		return days > 0;
	}

	/** Active, past its first day of sale and before the end of sale. */
	public boolean onSale(Instant at) {
		return active && (availableFrom == null || !at.isBefore(availableFrom))
				&& (availableUntil == null || at.isBefore(availableUntil));
	}

	public static final int MIN_PRICE = 1000;

	public static final int MAX_PRICE = 10_000_000;

	public String name(String locale) {
		return "en".equals(locale) ? nameEn : nameVi;
	}

	/** {@code dayBased}: the plan lasts days (its months stay 0, the days are not editable). */
	public static void validate(String nameVi, String nameEn, int priceVnd, int months, boolean dayBased) {
		if (nameVi == null || nameVi.isBlank() || nameVi.length() > 80 || nameEn == null || nameEn.isBlank()
				|| nameEn.length() > 80) {
			throw new InvalidInputException("Plan names are required (at most 80 characters)");
		}
		if (priceVnd < MIN_PRICE || priceVnd > MAX_PRICE) {
			throw new InvalidInputException("priceVnd must be between " + MIN_PRICE + " and " + MAX_PRICE);
		}
		if (!dayBased && (months < 1 || months > 36)) {
			throw new InvalidInputException("months must be between 1 and 36");
		}
	}

}
