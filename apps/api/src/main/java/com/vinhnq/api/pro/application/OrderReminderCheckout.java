package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.PaymentOrder;
import java.util.Optional;

/**
 * Checkout deep link for unpaid-order follow-up mails ({@code /me/pro/?plan=&voucher=}). An order from
 * {@link #HIGH_PLAN_VND} up is offered {@link #LIGHTER_PLAN} instead, only while that plan costs less than the order
 * ({@code lighterVnd}: its price now, empty when not on sale): from 01/01/2027 it costs more than some of them.
 */
final class OrderReminderCheckout {

	static final int HIGH_PLAN_VND = 99_000;

	static final String LIGHTER_PLAN = "PRO_3M";

	private OrderReminderCheckout() {
	}

	static String checkoutPlan(PaymentOrder order, Optional<Integer> lighterVnd) {
		return suggestLighterPro3m(order, lighterVnd) ? LIGHTER_PLAN : order.planCode();
	}

	static boolean suggestLighterPro3m(PaymentOrder order, Optional<Integer> lighterVnd) {
		// A course has no lighter version: Pro is another product, so its reminder stays about the course.
		return !order.isCourse() && !LIGHTER_PLAN.equals(order.planCode()) && order.regularVnd() >= HIGH_PLAN_VND
				&& lighterVnd.filter(price -> price < order.amountVnd()).isPresent();
	}

	static String path(PaymentOrder order, Optional<Integer> lighterVnd, Optional<String> runningVoucherCode) {
		StringBuilder path = new StringBuilder("/me/pro/?plan=").append(checkoutPlan(order, lighterVnd));
		runningVoucherCode.filter(code -> !order.isCourse() && !code.isBlank())
			.or(() -> Optional.ofNullable(order.voucherCode()).filter(code -> !code.isBlank()))
			.ifPresent(code -> path.append("&voucher=").append(code));
		return path.toString();
	}

}
