package com.vinhnq.api.pro.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.Test;

/** Plan.asOf / onSale and LaunchBonus at the edges of 13/12/2026 00:00 Vietnam time. */
class PricingRulesTest {

	private static final Instant SWITCH = Instant.parse("2026-12-12T17:00:00Z");

	private static final Plan THREE = new Plan("PRO_3M", "Pro 3 tháng", "Pro 3 months", 79000, 3, true, false, null,
			109000, SWITCH);

	private static final Plan ONE = new Plan("PRO_1M", "Pro 1 tháng", "Pro 1 month", 45000, 1, true, false, SWITCH,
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
		Plan off = new Plan("PRO_1M", "a", "b", 45000, 1, false, false, null, null, null);
		assertThat(off.onSale(SWITCH)).isFalse();
	}

	@Test
	void givenTheLaunchWeek_thenOnly3MonthOrdersPaidInsideItGetTheBonus() {
		assertThat(LaunchBonus.offeredFor("PRO_3M", LaunchBonus.FROM.minusMillis(1))).isZero();
		assertThat(LaunchBonus.offeredFor("PRO_3M", LaunchBonus.FROM)).isEqualTo(1);
		assertThat(LaunchBonus.offeredFor("PRO_3M", SWITCH.minusMillis(1))).isEqualTo(1);
		assertThat(LaunchBonus.offeredFor("PRO_3M", SWITCH)).isZero();
		assertThat(LaunchBonus.offeredFor("PRO_12M", SWITCH.minusSeconds(60))).isZero();
		assertThat(LaunchBonus.offeredFor("PRO_LIFE", SWITCH.minusSeconds(60))).isZero();
	}

}
