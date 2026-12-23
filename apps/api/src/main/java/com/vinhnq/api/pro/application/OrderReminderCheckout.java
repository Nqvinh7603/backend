package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.PaymentOrder;
import java.util.Optional;

/** Checkout deep link for unpaid-order follow-up mails ({@code /me/pro/?plan=&voucher=}). */
final class OrderReminderCheckout {

	static final int HIGH_PLAN_VND = 99_000;

	static final String LIGHTER_PLAN = "PRO_3M";

	private OrderReminderCheckout() {
	}

	static boolean isHighPrice(PaymentOrder order) {
		// A course has no lighter version: Pro is another product, so its reminder stays about the course.
		return !order.isCourse() && (order.regularVnd() >= HIGH_PLAN_VND || order.amountVnd() >= HIGH_PLAN_VND);
	}

	static String checkoutPlan(PaymentOrder order) {
		return isHighPrice(order) ? LIGHTER_PLAN : order.planCode();
	}

	static boolean suggestLighterPro3m(PaymentOrder order) {
		return isHighPrice(order) && !LIGHTER_PLAN.equals(order.planCode());
	}

	static String path(PaymentOrder order, Optional<String> runningVoucherCode) {
		StringBuilder path = new StringBuilder("/me/pro/?plan=").append(checkoutPlan(order));
		runningVoucherCode.filter(code -> !order.isCourse() && !code.isBlank())
			.or(() -> Optional.ofNullable(order.voucherCode()).filter(code -> !code.isBlank()))
			.ifPresent(code -> path.append("&voucher=").append(code));
		return path.toString();
	}

}