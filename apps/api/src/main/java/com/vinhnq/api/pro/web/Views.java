package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.ProRequest;
import com.vinhnq.api.pro.domain.UserRef;
import java.time.Instant;

/** Response bodies shared by the member and admin controllers. */
final class Views {

	private Views() {
	}

	record UserBody(long id, String email, String name, String avatarUrl, int rank) {

		static UserBody of(UserRef u) {
			return new UserBody(u.id(), u.email(), u.name(), u.avatarUrl(), u.rank());
		}

	}

	record RequestBody(long id, String status, String goal, String profileUrl, Instant createdAt, Instant decidedAt,
			String decisionNote) {

		static RequestBody of(ProRequest r) {
			return new RequestBody(r.id(), r.status().name(), r.goal(), r.profileUrl(), r.createdAt(), r.decidedAt(),
					r.decisionNote());
		}

	}

	record OrderBody(String code, String plan, String planName, int amountVnd, int regularPriceVnd, boolean promo,
			int months, int days, String status, Instant createdAt, Instant expiresAt, Instant claimedAt, Instant confirmedAt,
			String qrPayload, String accountName, String memo, String voucherCode, String discount, boolean lifetime,
			String tier, String notebook, int creditVnd, int creditDays, boolean weekCredit) {

		static OrderBody of(PaymentOrder o, Plan plan, String locale, PaymentService payments) {
			return new OrderBody(o.code(), o.planCode(), plan == null ? o.planCode() : plan.name(locale), o.amountVnd(),
					o.regularVnd(), o.promo(), o.months(), o.days(), o.status().name(), o.createdAt(), o.expiresAt(),
					o.claimedAt(), o.confirmedAt(), payments.qrPayload(o), payments.accountName(), o.code(),
					o.voucherCode(), o.discount(), plan != null && plan.lifetime(), o.kind(), o.notebook(), o.creditVnd(),
					o.creditDays(), o.weekCredit());
		}

	}

	/**
	 * The combo Pro {@code months} + every notebook ({@code ProCombo}), one price for everyone. {@code separateVnd}:
	 * PRO_3M + NB_ALL bought apart (null when unknown); {@code savingVnd}: the difference (0 = not cheaper).
	 */
	record ComboBody(String code, String name, int priceVnd, int months, Integer separateProVnd,
			Integer separateVnd, int savingVnd) {

		static ComboBody of(PaymentService.ComboOffer offer, String locale) {
			Plan p = offer.plan();
			return new ComboBody(p.code(), p.name(locale), p.priceVnd(), p.months(), offer.separateProVnd(),
					offer.separateVnd(), offer.savingVnd());
		}

	}

	static String locale(String explicit, String acceptLanguage) {
		String source = explicit != null && !explicit.isBlank() ? explicit : acceptLanguage;
		return source != null && source.strip().toLowerCase().startsWith("en") ? "en" : "vi";
	}

}
