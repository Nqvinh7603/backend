package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Upgrade credit from the 7-day plan ("Thử 7 ngày trước, thích thì nâng cấp"). Given a member who paid 19.000đ for
 * PRO_7D less than 7 days ago, when they order a longer Pro plan, then the server takes the 19k off the regular price,
 * once per 7-day order, and only when it beats every other discount (never stacked).
 */
class WeekUpgradeTest extends ProSupport {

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
	void givenAWeekPaidTwoDaysAgo_whenOrderingPro3M_thenTheWeekPriceComesOffOnceAndCheckoutSaysSo() throws Exception {
		AppUser member = existingUser();
		long week = paidWeek(member, Instant.now().minus(Duration.ofDays(2)));

		getAs(member, "/api/pro/status").andExpect(jsonPath("$.neverPaid").value(false))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].weekCreditVnd").value(19000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].promo.priceVnd").value(90000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].promo.personal").value(true))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_12M')].weekCreditVnd").value(19000));

		String code = read(order(member, "PRO_3M").andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(90000))
			.andExpect(jsonPath("$.creditVnd").value(19000))
			.andExpect(jsonPath("$.weekCredit").value(true))
			.andExpect(jsonPath("$.promo").value(false))
			.andExpect(jsonPath("$.voucherCode").doesNotExist()), "$.code");
		assertThat(jdbc.queryForObject("select credit_order_id from payment_order where code = ?", Long.class, code))
			.isEqualTo(week);

		// Paid: the credit is used; the next order of the same member is at the regular price.
		postJson(admin(), "/api/admin/pro/orders/" + code + "/confirm", bankRef(code)).andExpect(status().isOk());
		order(member, "PRO_12M").andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(199000))
			.andExpect(jsonPath("$.weekCredit").value(false));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].weekCreditVnd")
			.value(Matchers.contains(Matchers.nullValue())));
	}

	@Test
	void givenAWeekPaidEightDaysAgoOrAnOtherPlan_whenOrdering_thenRegularPrice() throws Exception {
		AppUser late = existingUser();
		paidWeek(late, Instant.now().minus(Duration.ofDays(8)));
		order(late, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(109000))
			.andExpect(jsonPath("$.weekCredit").value(false));

		AppUser weekAgain = existingUser();
		paidWeek(weekAgain, Instant.now().minus(Duration.ofDays(1)));
		jdbc.update("update pro_plan set active = true, available_from = null where code = 'PRO_7D'");
		order(weekAgain, "PRO_7D").andExpect(jsonPath("$.weekCredit").value(false))
			.andExpect(jsonPath("$.creditVnd").value(0));
	}

	@Test
	void givenAWeekCreditAndABetterVoucher_whenOrdering_thenOnlyTheVoucherAppliesAndTheCreditStays() throws Exception {
		AppUser member = existingUser();
		paidWeek(member, Instant.now().minus(Duration.ofDays(1)));
		String half = voucher(50);
		// 50% off 109k = 54k < 90k: the voucher wins and the 19k does not come off on top.
		order(member, "PRO_3M", half).andExpect(jsonPath("$.amountVnd").value(54000))
			.andExpect(jsonPath("$.voucherCode").value(half))
			.andExpect(jsonPath("$.creditVnd").value(0))
			.andExpect(jsonPath("$.weekCredit").value(false));
		String small = voucher(10);
		// 10% off = 98k > 90k: the credit wins, the voucher is not used.
		order(member, "PRO_3M", small).andExpect(jsonPath("$.amountVnd").value(90000))
			.andExpect(jsonPath("$.voucherCode").doesNotExist())
			.andExpect(jsonPath("$.weekCredit").value(true));
	}

	@Test
	void givenACreditAlreadyClaimedOnAnotherOrder_whenOrderingAgain_thenNoSecondCredit() throws Exception {
		AppUser member = existingUser();
		long week = paidWeek(member, Instant.now().minus(Duration.ofDays(1)));
		jdbc.update("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, created_at,
				                           expires_at, claimed_at, credit_vnd, credit_order_id)
				values (?, ?, 'PRO_12M', 180000, 199000, 12, 'PAID_CLAIMED', now(), now() + interval '1 day', now(), 19000, ?)""",
				orderCode(), member.id(), week);
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].weekCreditVnd")
			.value(Matchers.contains(Matchers.nullValue())));
	}

	@Test
	void givenANewMember_whenCheckoutLoads_thenNeverPaidAndRealNumbersOnly() throws Exception {
		AppUser member = existingUser();
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.neverPaid").value(true))
			.andExpect(jsonPath("$.proof").exists());
		mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/pro/plans"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.proof").exists());
	}

	// --- helpers --------------------------------------------------------------------------------------------

	/** A CONFIRMED PRO_7D order of 19.000đ paid at {@code paidAt}; returns its id. */
	private long paidWeek(AppUser user, Instant paidAt) {
		return jdbc.queryForObject("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, days, status,
				                           created_at, expires_at, confirmed_at)
				values (?, ?, 'PRO_7D', 19000, 19000, 0, 7, 'CONFIRMED', ?, ?, ?) returning id""", Long.class,
				orderCode(), user.id(), Timestamp.from(paidAt.minusSeconds(600)),
				Timestamp.from(paidAt.plus(Duration.ofDays(1))), Timestamp.from(paidAt));
	}

	private String voucher(int percent) {
		String code = ("W" + UUID.randomUUID().toString().replace("-", "")).substring(0, 10).toUpperCase();
		jdbc.update("insert into pro_voucher (code, percent_off, plan_codes, max_redemptions) values (?, ?, 'PRO_3M', 100)",
				code, percent);
		return code;
	}

	private static String orderCode() {
		String alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
		StringBuilder code = new StringBuilder("SR");
		for (int index = 0; index < 5; index++) {
			code.append(alphabet.charAt(ThreadLocalRandom.current().nextInt(alphabet.length())));
		}
		return code.toString();
	}

	private ResultActions order(AppUser user, String plan) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\"}");
	}

	private ResultActions order(AppUser user, String plan, String voucher) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\",\"voucher\":\"" + voucher + "\"}");
	}

}
