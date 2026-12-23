package com.vinhnq.api.pro.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.pro.domain.OrderStatus;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.PlanTier;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class OrderReminderCheckoutTest {

	@Test
	void givenHighPriceOrder_thenCheckoutUsesPro3m_andLighterLine() {
		PaymentOrder order = order("PRO_12M", 199_000, 149_000, null);
		assertThat(OrderReminderCheckout.checkoutPlan(order)).isEqualTo("PRO_3M");
		assertThat(OrderReminderCheckout.suggestLighterPro3m(order)).isTrue();
		assertThat(OrderReminderCheckout.path(order, Optional.of("NOEL69K"))).isEqualTo("/me/pro/?plan=PRO_3M&voucher=NOEL69K");
	}

	@Test
	void givenSmallOrder_thenKeepsPlan_andFallsBackToOrderVoucher() {
		PaymentOrder order = order("PRO_3M", 99_000, 39_000, "RAMAT");
		assertThat(OrderReminderCheckout.checkoutPlan(order)).isEqualTo("PRO_3M");
		assertThat(OrderReminderCheckout.suggestLighterPro3m(order)).isFalse();
		assertThat(OrderReminderCheckout.path(order, Optional.empty())).isEqualTo("/me/pro/?plan=PRO_3M&voucher=RAMAT");
	}

	@Test
	void givenCourseOrder_thenStaysOnTheCourse_withoutAProVoucher() {
		PaymentOrder order = order("COURSE_EWALLET", 99_000, 99_000, null);
		assertThat(OrderReminderCheckout.suggestLighterPro3m(order)).isFalse();
		assertThat(OrderReminderCheckout.path(order, Optional.of("NOEL69K"))).isEqualTo("/me/pro/?plan=COURSE_EWALLET");
	}

	private static PaymentOrder order(String planCode, int regularVnd, int amountVnd, String voucherCode) {
		Instant now = Instant.parse("2031-03-04T07:00:00Z");
		return new PaymentOrder(1L, "SRTEST", 2L, planCode, amountVnd, regularVnd, 3, false, OrderStatus.PENDING, now,
				now.plusSeconds(86400), null, null, null, null, null, null, voucherCode, 0, 0, PlanTier.PRO, false, null, 0,
				0, java.util.List.of(), null, "COURSE_EWALLET".equals(planCode) ? "ewallet" : null);
	}

}