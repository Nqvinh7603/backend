package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.newsletter.application.ExpiryOfferMailService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.ConsentSource;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;

/**
 * The trial-expiry offer: a never-paying member whose free Pro ended less than 48 hours ago pays 79.000đ for Pro 3
 * months (server price at order time), once; 2 days before the end they see a reminder; never stacked with another
 * discount; one offer mail to members who consented.
 */
class ExpiryOfferTest extends ProSupport {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	@Autowired
	ExpiryOfferMailService offerMails;

	@BeforeEach
	void plans() {
		jdbc.update("update pro_promo set active = false");
		jdbc.update("update pro_plan set price_vnd = 109000, months = 3, active = true where code = 'PRO_3M'");
		jdbc.update("update pro_plan set price_vnd = 199000, months = 12, active = true where code = 'PRO_12M'");
	}

	@AfterEach
	void restore() {
		jdbc.update("update pro_promo set active = true");
	}

	@Test
	void givenFreeProEndedAnHourAgo_whenOrderingPro3M_thenTheServerCharges79kAndTheWindowIsUsed() throws Exception {
		AppUser member = freePro(Instant.now().minus(Duration.ofHours(1)));

		getAs(member, "/api/pro/status").andExpect(jsonPath("$.expiryOffer.stage").value("OFFER"))
			.andExpect(jsonPath("$.expiryOffer.planCode").value("PRO_3M"))
			.andExpect(jsonPath("$.expiryOffer.priceVnd").value(79000))
			.andExpect(jsonPath("$.expiryOffer.regularVnd").value(109000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].promo.priceVnd").value(79000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].promo.personal").value(true))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].promo.limited").value(false))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_12M')].promo").value(
					org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())));
		getAs(member, "/api/pro/offer").andExpect(status().isOk())
			.andExpect(jsonPath("$.stage").value("OFFER"))
			.andExpect(jsonPath("$.priceVnd").value(79000))
			.andExpect(jsonPath("$.card").value(true));

		order(member, "PRO_12M").andExpect(jsonPath("$.amountVnd").value(199000));
		String code = read(order(member, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(79000))
			.andExpect(jsonPath("$.regularPriceVnd").value(109000))
			.andExpect(jsonPath("$.promo").value(false)), "$.code");
		assertThat(jdbc.queryForObject("""
				select o.code from pro_expiry_offer x join payment_order o on o.id = x.order_id where x.user_id = ?""",
				String.class, member.id())).isEqualTo(code);
	}

	@Test
	void givenTheWindowUsed_whenALaterFreeProEndsToo_thenNoSecondOffer() throws Exception {
		AppUser member = freePro(Instant.now().minus(Duration.ofHours(1)));
		order(member, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(79000));
		postJson(member, "/api/pro/orders/" + read(getAs(member, "/api/pro/orders/current"), "$.code") + "/cancel", "{}");
		// The old window is moved back past its 48 hours, then a new gift ends an hour ago.
		jdbc.update("update pro_expiry_offer set expired_at = expired_at - interval '10 days' where user_id = ?",
				member.id());
		jdbc.update("update entitlement set expires_at = now() - interval '1 hour', starts_at = now() - interval '2 days'"
				+ " where user_id = ?", member.id());

		getAs(member, "/api/pro/status").andExpect(jsonPath("$.expiryOffer").doesNotExist());
		order(member, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(109000));
	}

	@Test
	void givenTheWindowPassedOrTheMemberPaidOnce_whenOrdering_thenRegularPrice() throws Exception {
		AppUser late = freePro(Instant.now().minus(Duration.ofHours(49)));
		getAs(late, "/api/pro/status").andExpect(jsonPath("$.expiryOffer").doesNotExist());
		order(late, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(109000));

		AppUser payer = freePro(Instant.now().minus(Duration.ofHours(1)));
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'PAYMENT', ?, ?)",
				payer.id(), Timestamp.from(Instant.now().minus(Duration.ofDays(200))),
				Timestamp.from(Instant.now().minus(Duration.ofDays(100))));
		getAs(payer, "/api/pro/status").andExpect(jsonPath("$.expiryOffer").doesNotExist());
		order(payer, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(109000));
	}

	@Test
	void givenFreeProEndsTomorrow_whenLooking_thenTheReminderWithTheEndAndNoDiscountYet() throws Exception {
		Instant end = Instant.now().plus(Duration.ofDays(1));
		AppUser member = freePro(end);

		getAs(member, "/api/pro/status").andExpect(jsonPath("$.expiryOffer.stage").value("REMINDER"))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].promo").value(
					org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())));
		getAs(member, "/api/pro/offer").andExpect(status().isOk())
			.andExpect(jsonPath("$.stage").value("REMINDER"))
			.andExpect(jsonPath("$.card").value(true));
		order(member, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(109000));

		AppUser early = freePro(Instant.now().plus(Duration.ofDays(3)));
		getAs(early, "/api/pro/status").andExpect(jsonPath("$.expiryOffer").doesNotExist());
	}

	@Test
	void givenTheOfferAndAnotherDiscount_whenOrdering_thenOnlyTheLowestApplies() throws Exception {
		AppUser withVoucher = freePro(Instant.now().minus(Duration.ofHours(2)));
		String half = voucher(50);
		// 50% off 109k = 54k < 79k: the voucher wins and the offer does not come off on top.
		order(withVoucher, "PRO_3M", half).andExpect(jsonPath("$.amountVnd").value(54000))
			.andExpect(jsonPath("$.voucherCode").value(half));
		String small = voucher(10);
		AppUser withSmall = freePro(Instant.now().minus(Duration.ofHours(2)));
		order(withSmall, "PRO_3M", small).andExpect(jsonPath("$.amountVnd").value(79000))
			.andExpect(jsonPath("$.voucherCode").doesNotExist());

		jdbc.update("update pro_promo set active = true, plan_code = 'PRO_3M', price_vnd = 49000, cap = 100000,"
				+ " starts_on = null, ends_on = null");
		AppUser withPromo = freePro(Instant.now().minus(Duration.ofHours(2)));
		order(withPromo, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(49000))
			.andExpect(jsonPath("$.promo").value(true));
		getAs(withPromo, "/api/pro/status").andExpect(
				jsonPath("$.plans[?(@.code == 'PRO_3M')].promo.personal").value(false));
	}

	@Test
	void givenFreshlyExpiredMembers_whenTheMailRuns_thenOneOfferMailToEveryoneWhoDidNotOptOut() throws Exception {
		Instant now = LocalDate.now(VN).atTime(10, 0).atZone(VN).toInstant();
		AppUser silent = freePro(now.minus(Duration.ofHours(3)));
		AppUser optedOut = freePro(now.minus(Duration.ofHours(3)));
		users.setMarketingConsent(optedOut, false, null);

		offerMails.run(now, 100);

		assertThat(outbox(silent)).isEqualTo(1);
		assertThat(outbox(optedOut)).isZero();
		offerMails.run(now.plusSeconds(1800), 100);
		assertThat(outbox(silent)).isEqualTo(1);
		// Quiet at night, and near the provider's daily limit.
		AppUser night = freePro(now.minus(Duration.ofHours(1)));
		assertThat(offerMails.run(LocalDate.now(VN).atTime(23, 0).atZone(VN).toInstant(), 100)).isZero();
		assertThat(offerMails.run(now, 20)).isZero();
		assertThat(outbox(night)).isZero();
	}

	@Test
	void givenAPublicPriceOf69k_whenTheMailRuns_thenItNamesThatPriceAndNever79k() {
		Instant now = LocalDate.now(VN).atTime(10, 0).atZone(VN).toInstant();
		jdbc.update("update pro_promo set active = true, plan_code = 'PRO_3M', price_vnd = 69000, cap = 100000,"
				+ " starts_on = null, ends_on = null");
		AppUser cheaper = freePro(now.minus(Duration.ofHours(3)));
		offerMails.run(now, 100);
		assertThat(subject(cheaper)).isEqualTo("Pro 3 tháng đang có giá 69k");
		assertThat(body(cheaper)).contains("69.000").doesNotContain("79").doesNotContain("chỉ dành cho bạn");

		jdbc.update("update pro_promo set price_vnd = 89000");
		AppUser personal = freePro(now.minus(Duration.ofHours(3)));
		offerMails.run(now, 100);
		assertThat(subject(personal)).contains("79k");
	}

	private String subject(AppUser user) {
		return jdbc.queryForObject("select subject from mail_outbox where kind = 'pro_expiry_offer' and recipient = ?",
				String.class, user.email());
	}

	private String body(AppUser user) {
		return jdbc.queryForObject("select text_body from mail_outbox where kind = 'pro_expiry_offer' and recipient = ?",
				String.class, user.email());
	}


	/** A member whose only Pro was granted for free and ends at {@code end}. */
	private AppUser freePro(Instant end) {
		AppUser user = existingUser();
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'GIFT', ?, ?)",
				user.id(), Timestamp.from(end.minus(Duration.ofDays(7))), Timestamp.from(end));
		return user;
	}

	private int outbox(AppUser user) {
		return jdbc.queryForObject("select count(*) from mail_outbox where kind = 'pro_expiry_offer' and recipient = ?",
				Integer.class, user.email());
	}

	private String voucher(int percent) {
		String code = ("X" + UUID.randomUUID().toString().replace("-", "")).substring(0, 10).toUpperCase();
		jdbc.update("insert into pro_voucher (code, percent_off, plan_codes, max_redemptions) values (?, ?, 'PRO_3M', 100)",
				code, percent);
		return code;
	}

	private ResultActions order(AppUser user, String plan) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\"}");
	}

	private ResultActions order(AppUser user, String plan, String voucher) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\",\"voucher\":\"" + voucher + "\"}");
	}

}
