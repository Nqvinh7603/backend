package com.vinhnq.api.pro.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

/**
 * Max upgrade credit (owner decision 12/12/2026), pure rules: paid Pro left is worth amount × remaining ÷ granted days,
 * comes off after the best Max discount, floors at the minimum price, and the credited Pro is used up while unpaid Pro
 * is frozen and resumes right after Max.
 */
class MaxCreditRulesTest {

	private static final Instant NOW = Instant.parse("2026-12-20T05:00:00Z");

	private static final Duration DAY = Duration.ofDays(1);

	private static final long PAID_ORDER = 501;

	private static Instant days(long n) {
		return NOW.plus(DAY.multipliedBy(n));
	}

	private static Entitlement paid(long id, Instant start, Instant end) {
		return new Entitlement(id, 7, EntitlementSource.PAYMENT, start, end, null, null, PAID_ORDER, start, null,
				PlanTier.PRO);
	}

	private static Entitlement row(long id, EntitlementSource source, PlanTier plan, Instant start, Instant end) {
		return new Entitlement(id, 7, source, start, end, null, null, null, start, null, plan);
	}

	private static Instant plusMonths(Instant at, int months) {
		return at.atOffset(java.time.ZoneOffset.UTC).plusMonths(months).toInstant();
	}

	/** PRO_3M paid 79.000đ, confirmed on 10/12/2026 12:00 (Vietnam): 90 days until 10/03/2027. */
	private static final Map<Long, MaxCredit.PaidPro> ORDERS = Map.of(PAID_ORDER,
			new MaxCredit.PaidPro(PAID_ORDER, "SRPAID1", 79_000, 3, 0));

	@Test
	void givenPaid3MonthsBought10DaysAgo_whenMaxNow_thenCreditIs80Of90DaysOfThePrice() {
		Entitlement pro = paid(1, days(-10), plusMonths(days(-10), 3));

		MaxCredit credit = MaxCredit.of(List.of(pro), NOW, ORDERS, false);

		// 79.000 × 80 ÷ 90 = 70.222,2 → 70.222đ (rounded down).
		assertThat(credit.days()).isEqualTo(80);
		assertThat(credit.valueVnd()).isEqualTo(70_222);
		assertThat(credit.parts()).singleElement()
			.isEqualTo(new MaxCredit.Part(1, PAID_ORDER, "SRPAID1", 79_000, 80, 90, 70_222));
	}

	@Test
	void givenLaunchOffer_thenCreditComesOffTheDiscountedPrice() {
		MaxCredit credit = MaxCredit.of(List.of(paid(1, days(-10), plusMonths(days(-10), 3))), NOW, ORDERS, false);
		int launch = 174_000; // MAX_3M 249.000đ −30%, rounded down to thousands

		assertThat(credit.apply(launch)).isEqualTo(103_778);
		assertThat(credit.usedOn(launch)).isEqualTo(70_222);
	}

	@Test
	void givenCreditAboveThePrice_thenFloorAtMinPrice_restForfeited() {
		MaxCredit credit = MaxCredit.of(List.of(paid(1, days(-10), plusMonths(days(-10), 3))), NOW, ORDERS, false);

		assertThat(credit.apply(50_000)).isEqualTo(Plan.MIN_PRICE);
		assertThat(credit.usedOn(50_000)).isEqualTo(49_000);
		// A price already at the floor takes nothing.
		assertThat(credit.apply(Plan.MIN_PRICE)).isEqualTo(Plan.MIN_PRICE);
	}

	@Test
	void givenGiftedManualOrBonusPro_thenNoCredit() {
		List<Entitlement> live = List.of(row(1, EntitlementSource.GIFT, PlanTier.PRO, days(-1), days(30)),
				row(2, EntitlementSource.MANUAL, PlanTier.PRO, days(30), days(60)),
				// Launch bonus month: PAYMENT without an order.
				row(3, EntitlementSource.PAYMENT, PlanTier.PRO, days(60), days(90)));

		assertThat(MaxCredit.of(live, NOW, ORDERS, false)).isEqualTo(MaxCredit.NONE);
	}

	@Test
	void givenPaidRowOfAnOrderNotInThePaidList_thenNoCredit() {
		// Lifetime plan or unconfirmed order: the repository leaves it out of the paid list.
		assertThat(MaxCredit.of(List.of(paid(1, days(-10), days(80))), NOW, Map.of(), false).isEmpty()).isTrue();
	}

	@Test
	void givenLifetimePro_thenNoCreditEvenWithPaidRows() {
		assertThat(MaxCredit.of(List.of(paid(1, days(-10), plusMonths(days(-10), 3))), NOW, ORDERS, true))
			.isEqualTo(MaxCredit.NONE);
	}

	@Test
	void givenPaidProQueuedAfterGift_thenItsWholePeriodIsCredited() {
		Entitlement gift = row(1, EntitlementSource.GIFT, PlanTier.PRO, days(-5), days(20));
		Entitlement pro = paid(2, days(20), plusMonths(days(20), 3));

		MaxCredit credit = MaxCredit.of(List.of(gift, pro), NOW, ORDERS, false);

		assertThat(credit.entitlementIds()).containsExactly(2L);
		assertThat(credit.valueVnd()).isEqualTo(79_000);
	}

	@Test
	void givenMaxActive_thenCreditCountsPaidProFromWhereTheNewMaxStarts() {
		// Max until day 10; paid Pro frozen behind it (started before the first Max, extended by its length).
		Entitlement max = row(1, EntitlementSource.PAYMENT, PlanTier.MAX, days(-20), days(10));
		Instant start = days(-40);
		Entitlement pro = paid(2, start, plusMonths(start, 3).plus(DAY.multipliedBy(30)));
		Instant maxStart = AccessTimeline.of(List.of(max, pro), NOW).maxStart();

		MaxCredit credit = MaxCredit.of(List.of(max, pro), maxStart, ORDERS, false);

		long total = AccessTimeline.days(Duration.between(start, plusMonths(start, 3)));
		long remaining = AccessTimeline.days(Duration.between(days(10), pro.expiresAt()));
		assertThat(credit.days()).isEqualTo(remaining);
		assertThat(credit.valueVnd()).isEqualTo((int) (79_000L * remaining / total));
	}

	@Test
	void givenPaidThenGift_whenUpgrade_thenPaidEndsAtMaxStart_giftResumesRightAfterMax() {
		Entitlement pro = paid(1, days(-10), days(80));
		Entitlement gift = row(2, EntitlementSource.GIFT, PlanTier.PRO, days(80), days(100));
		Duration length = DAY.multipliedBy(30);

		AccessTimeline.Upgrade upgrade = AccessTimeline.upgrade(List.of(pro, gift), NOW, length, Set.of(1L));

		assertThat(upgrade.cut()).containsExactly(pro);
		assertThat(upgrade.dropped()).isEmpty();
		assertThat(upgrade.shifts()).singleElement().satisfies(s -> {
			assertThat(s.row()).isEqualTo(gift);
			assertThat(s.newStartsAt()).isEqualTo(days(30));
			assertThat(s.newExpiresAt()).isEqualTo(days(50));
		});
	}

	@Test
	void givenGiftThenPaid_whenUpgrade_thenGiftFrozen_paidDropped() {
		Entitlement gift = row(1, EntitlementSource.GIFT, PlanTier.PRO, days(-5), days(20));
		Entitlement pro = paid(2, days(20), days(110));

		AccessTimeline.Upgrade upgrade = AccessTimeline.upgrade(List.of(gift, pro), NOW, DAY.multipliedBy(30),
				Set.of(2L));

		assertThat(upgrade.dropped()).containsExactly(pro);
		assertThat(upgrade.shifts()).singleElement().satisfies(s -> {
			assertThat(s.newStartsAt()).isEqualTo(days(-5));
			assertThat(s.newExpiresAt()).isEqualTo(days(50));
		});
	}

	@Test
	void givenNothingCredited_thenUpgradeIsTheOldFreeze() {
		List<Entitlement> live = List.of(row(1, EntitlementSource.GIFT, PlanTier.PRO, days(-5), days(20)),
				row(2, EntitlementSource.MANUAL, PlanTier.PRO, days(20), days(40)));

		assertThat(AccessTimeline.upgrade(live, NOW, DAY.multipliedBy(30), Set.of()).shifts())
			.isEqualTo(AccessTimeline.freeze(live, NOW, DAY.multipliedBy(30)));
	}

	@Test
	void givenPaidAndGift_thenKeepCountsOnlyTheGift() {
		List<Entitlement> live = List.of(paid(1, days(-10), days(80)),
				row(2, EntitlementSource.GIFT, PlanTier.PRO, days(80), days(100)));

		AccessTimeline.Keep keep = AccessTimeline.keepAfterUpgrade(live, NOW, 1, 0, Set.of(1L));

		assertThat(keep.days()).isEqualTo(20);
		assertThat(keep.resumesAt()).isEqualTo(plusMonths(NOW, 1));
		assertThat(AccessTimeline.keepAfterUpgrade(List.of(paid(1, days(-10), days(80))), NOW, 1, 0, Set.of(1L)))
			.isNull();
	}

	// --- Pro + notebooks combo: only the Pro portion counts -------------------------------------------------------

	private static final long COMBO_ORDER = 777;

	/** COMBO_3M_NB_ALL paid 179.000đ; list prices PRO_3M 109.000đ, NB_ALL 99.000đ. */
	private static final MaxCredit.PaidPro COMBO = MaxCredit.PaidPro.combo(COMBO_ORDER, "SRCOMBO", 179_000, 3, 0,
			109_000, 99_000);

	private static Entitlement comboRow(long id, Instant start, Instant end) {
		return new Entitlement(id, 7, EntitlementSource.PAYMENT, start, end, null, null, COMBO_ORDER, start, null,
				PlanTier.PRO);
	}

	@Test
	void givenComboPrices_whenSplit_thenProPortionIsPaidTimesProListOverBothLists() {
		// 179.000 × 109.000 ÷ 208.000 = 93.802,9 → 93.802đ.
		assertThat(MaxCredit.PaidPro.comboShare(179_000, 109_000, 99_000)).isEqualTo(93_802);
		assertThat(COMBO.amountVnd()).isEqualTo(93_802);
		assertThat(COMBO.combo()).isTrue();
		// Unknown Pro list price: nothing to credit; unknown notebooks price: the whole combo counts as Pro.
		assertThat(MaxCredit.PaidPro.comboShare(179_000, 0, 99_000)).isZero();
		assertThat(MaxCredit.PaidPro.comboShare(179_000, 109_000, 0)).isEqualTo(179_000);
		assertThat(MaxCredit.PaidPro.comboShare(0, 109_000, 99_000)).isZero();
	}

	@Test
	void givenComboBought10DaysAgo_whenMaxNow_thenProPortionProratedLikePaidPro() {
		Entitlement pro = comboRow(1, days(-10), plusMonths(days(-10), 3));

		MaxCredit credit = MaxCredit.of(List.of(pro), NOW, Map.of(COMBO_ORDER, COMBO), false);

		// 93.802 × 80 ÷ 90 = 83.379đ; Max 3 tháng at the launch price 174.000đ → 90.621đ.
		assertThat(credit.valueVnd()).isEqualTo(83_379);
		assertThat(credit.days()).isEqualTo(80);
		assertThat(credit.fromCombo()).isTrue();
		assertThat(credit.parts()).singleElement()
			.isEqualTo(new MaxCredit.Part(1, COMBO_ORDER, "SRCOMBO", 93_802, 80, 90, 83_379, true));
		assertThat(credit.apply(174_000)).isEqualTo(90_621);
	}

	@Test
	void givenPaidProAndCombo_thenBothCredited_onlyComboPartMarked() {
		Entitlement pro = paid(1, days(-10), plusMonths(days(-10), 3));
		Entitlement combo = comboRow(2, plusMonths(days(-10), 3), plusMonths(plusMonths(days(-10), 3), 3));

		MaxCredit credit = MaxCredit.of(List.of(pro, combo), NOW, Map.of(PAID_ORDER, ORDERS.get(PAID_ORDER),
				COMBO_ORDER, COMBO), false);

		assertThat(credit.entitlementIds()).containsExactly(1L, 2L);
		assertThat(credit.parts()).extracting(MaxCredit.Part::combo).containsExactly(false, true);
		// The queued combo is untouched so far: its whole Pro portion counts.
		assertThat(credit.valueVnd()).isEqualTo(70_222 + 93_802);
	}

	@Test
	void givenComboAndLifetimePro_thenNoCredit() {
		assertThat(MaxCredit.of(List.of(comboRow(1, days(-10), days(80))), NOW, Map.of(COMBO_ORDER, COMBO), true))
			.isEqualTo(MaxCredit.NONE);
	}

}
