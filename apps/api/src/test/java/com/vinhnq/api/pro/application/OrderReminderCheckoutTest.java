package com.vinhnq.api.pro.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.pro.domain.OrderStatus;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.PlanTier;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class OrderReminderCheckoutTest {

	private static final Optional<Integer> TODAY = Optional.of(109_000);

	/** The price of Pro 3 months from 01/01/2027. */
	private static final Optional<Integer> IN_2027 = Optional.of(149_000);

	@Test
	void givenADearerOrder_thenCheckoutUsesPro3m_andLighterLine() {
		PaymentOrder order = order("PRO_12M", 199_000, 199_000, null);
		assertThat(OrderReminderCheckout.checkoutPlan(order, TODAY)).isEqualTo("PRO_3M");
		assertThat(OrderReminderCheckout.suggestLighterPro3m(order, TODAY)).isTrue();
		assertThat(OrderReminderCheckout.path(order, TODAY, Optional.of("NOEL69K")))
			.isEqualTo("/me/pro/?plan=PRO_3M&voucher=NOEL69K");
	}

	@Test
	void givenPro3mCostsAsMuchOrMore_orIsNotSold_thenTheOrderedPlanStays() {
		PaymentOrder notebooks = order("NB_ALL", 99_000, 99_000, null);
		assertThat(OrderReminderCheckout.suggestLighterPro3m(notebooks, IN_2027)).isFalse();
		assertThat(OrderReminderCheckout.path(notebooks, IN_2027, Optional.empty())).isEqualTo("/me/pro/?plan=NB_ALL");

		PaymentOrder max = order("MAX_1M", 149_000, 149_000, null);
		assertThat(OrderReminderCheckout.checkoutPlan(max, IN_2027)).isEqualTo("MAX_1M");
		assertThat(OrderReminderCheckout.checkoutPlan(max, Optional.of(148_000))).isEqualTo("PRO_3M");
		assertThat(OrderReminderCheckout.checkoutPlan(max, Optional.empty())).isEqualTo("MAX_1M");
	}

	@Test
	void givenAnOrderAtADealPrice_thenPro3mMustBeatWhatTheMemberPays_notTheListPrice() {
		PaymentOrder yearEnd = order("PRO_12M", 199_000, 149_000, null);
		assertThat(OrderReminderCheckout.checkoutPlan(yearEnd, TODAY)).isEqualTo("PRO_3M");
		assertThat(OrderReminderCheckout.checkoutPlan(yearEnd, IN_2027)).isEqualTo("PRO_12M");
	}

	@Test
	void givenSmallOrder_thenKeepsPlan_andFallsBackToOrderVoucher() {
		PaymentOrder order = order("PRO_3M", 99_000, 39_000, "RAMAT");
		assertThat(OrderReminderCheckout.checkoutPlan(order, TODAY)).isEqualTo("PRO_3M");
		assertThat(OrderReminderCheckout.suggestLighterPro3m(order, TODAY)).isFalse();
		assertThat(OrderReminderCheckout.path(order, TODAY, Optional.empty()))
			.isEqualTo("/me/pro/?plan=PRO_3M&voucher=RAMAT");
	}

	@Test
	void givenCourseOrder_thenStaysOnTheCourse_withoutAProVoucher() {
		PaymentOrder order = order("COURSE_EWALLET", 99_000, 99_000, null);
		Optional<Integer> cheap = Optional.of(59_000);
		assertThat(OrderReminderCheckout.suggestLighterPro3m(order, cheap)).isFalse();
		assertThat(OrderReminderCheckout.path(order, cheap, Optional.of("NOEL69K")))
			.isEqualTo("/me/pro/?plan=COURSE_EWALLET");
	}

	private static PaymentOrder order(String planCode, int regularVnd, int amountVnd, String voucherCode) {
		Instant now = Instant.parse("2031-03-04T07:00:00Z");
		return new PaymentOrder(1L, "SRTEST", 2L, planCode, amountVnd, regularVnd, 3, false, OrderStatus.PENDING, now,
				now.plusSeconds(86400), null, null, null, null, null, null, voucherCode, 0, 0, PlanTier.PRO, false, null, 0,
				0, java.util.List.of(), null, "COURSE_EWALLET".equals(planCode) ? "ewallet" : null);
	}

}