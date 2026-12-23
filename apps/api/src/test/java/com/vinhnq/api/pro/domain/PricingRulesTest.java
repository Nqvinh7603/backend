package com.vinhnq.api.pro.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.Test;

/** Plan.asOf / onSale and LaunchBonus at the edges of 13/12/2026 00:00 Vietnam time. */
class PricingRulesTest {

	private static final Instant SWITCH = Instant.parse("2026-12-12T17:00:00Z");

	private static final Plan THREE = new Plan("PRO_3M", "Pro 3 tháng", "Pro 3 months", 79000, 3, 0, true, false, null,
			109000, SWITCH);

	private static final Plan ONE = new Plan("PRO_1M", "Pro 1 tháng", "Pro 1 month", 45000, 1, 0, true, false, SWITCH,
			null, null);

	@Test
	void givenAScheduledPrice_whenAskedOneMillisecondBeforeAndAtTheSwitch_thenOldThenNewPrice() {
		assertThat(THREE.asOf(SWITCH.minusMillis(1)).priceVnd()).isEqualTo(79000);
		assertThat(THREE.asOf(SWITCH.minusMillis(1)).nextPriceVnd()).isEqualTo(109000);
		assertThat(THREE.asOf(SWITCH).priceVnd()).isEqualTo(109000);
		assertThat(THREE.asOf(SWITCH).nextPriceVnd()).isNull();
	}

	@Test
	void givenAPlanAvailableFromTheSwitch_thenItIsNotSoldBefore_andAnInactivePlanNever() {
		assertThat(LaunchBonus.UNTIL).isEqualTo(SWITCH);
		assertThat(ONE.onSale(SWITCH.minusMillis(1))).isFalse();
		assertThat(ONE.onSale(SWITCH)).isTrue();
		Plan off = new Plan("PRO_1M", "a", "b", 45000, 1, 0, false, false, null, null, null);
		assertThat(off.onSale(SWITCH)).isFalse();
	}

	@Test
	void givenAPlanWithAnEndOfSale_thenItIsSoldUntilThatInstant_andANewPriceKeepsTheEnd() {
		Instant newYear = Instant.parse("2026-12-31T17:00:00Z");
		Plan life = new Plan("PRO_LIFE", "Pro trọn đời", "Lifetime Pro", 299000, 36, 0, true, true, null, 399000, SWITCH,
				PlanTier.PRO, null, null, newYear);
		assertThat(life.onSale(newYear.minusMillis(1))).isTrue();
		assertThat(life.onSale(newYear)).isFalse();
		assertThat(life.asOf(SWITCH).priceVnd()).isEqualTo(399000);
		assertThat(life.asOf(SWITCH).onSale(newYear)).as("folding the price keeps the end of sale").isFalse();
		assertThat(THREE.onSale(newYear)).as("no end of sale").isTrue();
	}

	@Test
	void givenTheLaunchWeek_thenOnly3MonthOrdersPaidInsideItGetTheBonus() {
		assertThat(LaunchBonus.offeredFor("PRO_3M", LaunchBonus.FROM.minusMillis(1))).isZero();
		assertThat(LaunchBonus.offeredFor("PRO_3M", LaunchBonus.FROM)).isEqualTo(1);
		assertThat(LaunchBonus.offeredFor("PRO_3M", SWITCH.minusMillis(1))).isEqualTo(1);
		assertThat(LaunchBonus.offeredFor("PRO_3M", SWITCH)).isZero();
		assertThat(LaunchBonus.offeredFor("PRO_12M", SWITCH.minusSeconds(60))).isZero();
		assertThat(LaunchBonus.offeredFor("PRO_LIFE", SWITCH.minusSeconds(60))).isZero();
		assertThat(LaunchBonus.offeredFor("PRO_7D", SWITCH.minusSeconds(60))).isZero();
	}

	@Test
	void givenADayBasedPlan_thenOnlyAVoucherNamingItCoversIt() {
		Plan week = new Plan("PRO_7D", "Pro 7 ngày", "Pro 7 days", 19000, 0, 7, true, false, SWITCH, null, null);
		assertThat(week.dayBased()).isTrue();
		assertThat(ONE.dayBased()).isFalse();
		assertThat(voucher(null).coversPlan(week)).as("no plan list = month-based plans only").isFalse();
		assertThat(voucher(null).coversPlan(ONE)).isTrue();
		assertThat(voucher(java.util.List.of("PRO_3M")).coversPlan(week)).isFalse();
		assertThat(voucher(java.util.List.of("PRO_7D")).coversPlan(week)).isTrue();
	}

	private static Voucher voucher(java.util.List<String> plans) {
		return new Voucher(1, "TEST10", 10, null, plans, null, null, null, 1, true, Instant.EPOCH, null, 0);
	}

}
