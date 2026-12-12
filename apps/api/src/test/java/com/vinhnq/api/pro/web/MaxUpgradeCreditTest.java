package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Max upgrade credit (owner decision 12/12/2026): paid Pro left is worth amountVnd × remaining ÷ granted days, comes
 * off the Max price after its best discount (floor {@code Plan.MIN_PRICE}), and is used up when the Max order is paid.
 * Unpaid Pro (gifted, granted) gives no credit and keeps the freeze-and-resume rule. Paid through the SePay webhook.
 */
@Import(ProMaxTest.ClockConfig.class)
class MaxUpgradeCreditTest extends ProSupport {

	private static final int PRO_PRICE = 79_000;

	@Autowired
	ProMaxTest.MovableClock clock;

	@BeforeEach
	void maxLaunched() {
		jdbc.update("update pro_promo set active = false");
		jdbc.update("update pro_plan set active = true where code like 'MAX_%'");
		jdbc.update("update pro_plan set price_vnd = 99000 where code = 'MAX_1M'");
		jdbc.update("update pro_plan set price_vnd = 249000 where code = 'MAX_3M'");
		jdbc.update("update pro_plan set price_vnd = ?, months = 3, active = true where code = 'PRO_3M'", PRO_PRICE);
		setFlag("pro_max", "EVERYONE");
	}

	@AfterEach
	void restore() {
		clock.reset();
		setFlag("pro_max", "STAFF");
		jdbc.update("update pro_max_launch set launched_at = null");
		jdbc.update("update pro_voucher set active = false, starts_at = null, ends_at = null where code = 'MAXLAUNCH'");
		jdbc.update("update pro_promo set active = true");
	}

	// --- helpers ---------------------------------------------------------------------------------------------

	private ResultActions order(AppUser user, String plan) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\"}");
	}

	private ResultActions sepay(String code, int amount) throws Exception {
		String body = "{\"id\":" + Math.abs(UUID.randomUUID().getMostSignificantBits() % 1_000_000_000L)
				+ ",\"gateway\":\"MBBank\",\"transferType\":\"in\",\"transferAmount\":" + amount
				+ ",\"code\":null,\"content\":\"MBVCB.1 " + code + " FT\",\"referenceCode\":\"FT" + code + "\"}";
		return mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	/** Orders {@code plan}, pays it over the bank feed; @return the order code. */
	private String buy(AppUser user, String plan) throws Exception {
		ResultActions created = order(user, plan);
		String code = read(created, "$.code");
		sepay(code, Integer.parseInt(read(created, "$.amountVnd"))).andExpect(jsonPath("$.result").value("CONFIRMED"));
		return code;
	}

	/** Live and revoked rows of one tier, soonest first. */
	private List<Map<String, Object>> rows(AppUser user, String plan) {
		return jdbc.queryForList("""
				select id, starts_at, expires_at, source, revoked_at, order_id from entitlement
				where user_id = ? and plan = ? order by starts_at, id""", user.id(), plan);
	}

	private static Instant at(Object timestamp) {
		return timestamp == null ? null : ((Timestamp) timestamp).toInstant();
	}

	private static long days(Instant from, Instant to) {
		return (Duration.between(from, to).toSeconds() + 43_200) / 86_400;
	}

	/** Credit of one paid 3-month Pro row bought {@code ago} days before now: [remaining days, value]. */
	private long[] expectedCredit(Map<String, Object> pro, int ago) {
		Instant start = at(pro.get("starts_at"));
		long total = days(start, start.atOffset(ZoneOffset.UTC).plusMonths(3).toInstant());
		long remaining = total - ago;
		return new long[] { remaining, (long) PRO_PRICE * remaining / total };
	}

	private AccessTimeline timeline(AppUser user) {
		return entitlements.timeline(user.id());
	}

	// --- 1. paid Pro → credit, exact ---------------------------------------------------------------------------

	@Test
	void givenPaid3MonthPro_bought10DaysAgo_whenChecksOut_thenMaxPriceMinusExactCredit() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		clock.advance(Duration.ofDays(10));
		long[] credit = expectedCredit(rows(member, "PRO").getFirst(), 10);
		int pay = 249_000 - (int) credit[1];

		getAs(member, "/api/pro/status")
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit.days").value((int) credit[0]))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit.valueVnd").value((int) credit[1]))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit.priceVnd").value(249_000))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit.payVnd").value(pay))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit.forfeitedVnd").value(0))
			// Paid Pro is used up, so nothing is kept for after Max; Pro plans carry no credit.
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].keep").value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.nullValue())))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].credit").value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.nullValue())));

		order(member, "MAX_3M").andExpect(jsonPath("$.amountVnd").value(pay))
			.andExpect(jsonPath("$.regularPriceVnd").value(249_000))
			.andExpect(jsonPath("$.creditVnd").value((int) credit[1]))
			.andExpect(jsonPath("$.creditDays").value((int) credit[0]));
	}

	@Test
	void givenMaxOrderWithCredit_whenPaid_thenPaidProEndsAtMaxStart_maxGranted_noProAfterMax() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		clock.advance(Duration.ofDays(10));
		long proId = ((Number) rows(member, "PRO").getFirst().get("id")).longValue();

		String code = buy(member, "MAX_1M");

		Map<String, Object> max = rows(member, "MAX").getFirst();
		Map<String, Object> pro = rows(member, "PRO").getFirst();
		assertThat(at(pro.get("expires_at"))).isEqualTo(at(max.get("starts_at")));
		assertThat(pro.get("revoked_at")).isNull();
		assertThat(at(max.get("expires_at")))
			.isEqualTo(at(max.get("starts_at")).atOffset(ZoneOffset.UTC).plusMonths(1).toInstant());
		AccessTimeline t = timeline(member);
		assertThat(t.max()).isTrue();
		assertThat(t.proAfterMax()).isFalse();
		assertThat(jdbc.queryForObject("select count(*) from audit_log where action = 'pro.max.credit_used'"
				+ " and target = ?", Integer.class, "payment_order:" + code)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select detail::text from audit_log where action = 'pro.max.credit_used'"
				+ " and target = ?", String.class, "payment_order:" + code)).contains("\"ended\": [" + proId + "]");

		// The webhook repeating changes nothing.
		sepay(code, jdbc.queryForObject("select amount_vnd from payment_order where code = ?", Integer.class, code))
			.andExpect(jsonPath("$.result").value("DUPLICATE"));
		assertThat(jdbc.queryForObject("select count(*) from audit_log where action = 'pro.max.credit_used'"
				+ " and target = ?", Integer.class, "payment_order:" + code)).isEqualTo(1);

		clock.advance(Duration.ofDays(32));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.tier").value("MEMBER"));
	}

	@Test
	void givenMaxOrderWithCredit_thenAdminListShowsTheCredit() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		clock.advance(Duration.ofDays(10));
		long[] credit = expectedCredit(rows(member, "PRO").getFirst(), 10);
		String code = read(order(member, "MAX_1M"), "$.code");

		getAs(admin(), "/api/admin/pro/orders?q=" + code).andExpect(jsonPath("$.items[0].creditVnd").value((int) credit[1]))
			.andExpect(jsonPath("$.items[0].creditDays").value((int) credit[0]))
			.andExpect(jsonPath("$.items[0].amountVnd").value(99_000 - (int) credit[1]));
	}

	// --- 2. gifted Pro → no credit, frozen and resumed as before -------------------------------------------------

	@Test
	void givenGiftedPro50Days_whenBuysMax_thenNoCredit_giftFrozenAndResumes() throws Exception {
		AppUser member = existingUser();
		grant(member, Instant.now().plus(Duration.ofDays(50)));

		getAs(member, "/api/pro/status")
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_1M')].credit").value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.nullValue())))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_1M')].keep.days").value(50));
		order(member, "MAX_1M").andExpect(jsonPath("$.amountVnd").value(99_000)).andExpect(jsonPath("$.creditVnd").value(0));
		buy(member, "MAX_1M");

		AccessTimeline t = timeline(member);
		assertThat(t.proAfterMax()).isTrue();
		assertThat(t.frozenProDays()).isEqualTo(50);
	}

	// --- 3. paid + gift: paid credited and used up, gift resumes right after Max ---------------------------------

	@Test
	void givenPaidProThenGiftQueued_whenBuysMax_thenPaidCredited_giftResumesRightAfterMax() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		tx.executeWithoutResult(s -> entitlements.grantDays(member.id(), EntitlementSource.GIFT, 20, "gift"));
		clock.advance(Duration.ofDays(10));
		long[] credit = expectedCredit(rows(member, "PRO").getFirst(), 10);

		getAs(member, "/api/pro/status")
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_1M')].credit.valueVnd").value((int) credit[1]))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_1M')].keep.days").value(20));
		ResultActions created = order(member, "MAX_1M").andExpect(jsonPath("$.amountVnd").value(99_000 - (int) credit[1]));
		sepay(read(created, "$.code"), 99_000 - (int) credit[1]).andExpect(jsonPath("$.result").value("CONFIRMED"));

		Map<String, Object> max = rows(member, "MAX").getFirst();
		List<Map<String, Object>> pro = rows(member, "PRO");
		assertThat(at(pro.get(0).get("expires_at"))).isEqualTo(at(max.get("starts_at")));
		Map<String, Object> gift = pro.get(1);
		assertThat(gift.get("source")).isEqualTo("GIFT");
		assertThat(at(gift.get("starts_at"))).isEqualTo(at(max.get("expires_at")));
		assertThat(at(gift.get("expires_at"))).isEqualTo(at(max.get("expires_at")).plus(Duration.ofDays(20)));
		assertThat(timeline(member).frozenProDays()).isEqualTo(20);
	}

	// --- 4. launch voucher first, then the credit -----------------------------------------------------------------

	@Test
	void givenLaunchOffer_whenPaidProBuysMax3M_thenCreditComesOffTheLaunchPrice() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		clock.advance(Duration.ofDays(10));
		jdbc.update("update pro_voucher set active = true, starts_at = now() - interval '1 hour', ends_at = now() + interval '60 days' where code = 'MAXLAUNCH'");
		jdbc.update("update pro_max_launch set launched_at = now() - interval '1 hour'");
		long[] credit = expectedCredit(rows(member, "PRO").getFirst(), 10);
		int pay = 174_000 - (int) credit[1];

		getAs(member, "/api/pro/status")
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].maxDiscount.priceVnd").value(174_000))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit.priceVnd").value(174_000))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit.payVnd").value(pay));
		order(member, "MAX_3M").andExpect(jsonPath("$.amountVnd").value(pay))
			.andExpect(jsonPath("$.voucherCode").value("MAXLAUNCH"))
			.andExpect(jsonPath("$.creditVnd").value((int) credit[1]));
	}

	// --- 5. floor at the minimum price ------------------------------------------------------------------------------

	@Test
	void givenCreditAboveMaxPrice_whenOrders_thenPaysMinPrice_restForfeited() throws Exception {
		AppUser member = existingUser();
		jdbc.update("update pro_plan set price_vnd = 300000 where code = 'PRO_3M'");
		String proCode = buy(member, "PRO_3M");
		int paid = jdbc.queryForObject("select amount_vnd from payment_order where code = ?", Integer.class, proCode);

		getAs(member, "/api/pro/status")
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_1M')].credit.usedVnd").value(98_000))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_1M')].credit.payVnd").value(1_000))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_1M')].credit.forfeitedVnd").value(paid - 98_000));
		order(member, "MAX_1M").andExpect(jsonPath("$.amountVnd").value(1_000)).andExpect(jsonPath("$.creditVnd").value(98_000));
	}

	// --- 6. Pro changes while a Max order is open: re-priced ------------------------------------------------------

	@Test
	void givenOpenMaxOrderWithCredit_whenPaidProRevoked_thenStatusRepricesTheOrder() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		String first = read(order(member, "MAX_1M"), "$.code");
		long proId = ((Number) rows(member, "PRO").getFirst().get("id")).longValue();
		tx.executeWithoutResult(s -> entitlements.revokeEntitlement(proId, null, "refund"));

		ResultActions status = getAs(member, "/api/pro/status").andExpect(jsonPath("$.order.amountVnd").value(99_000))
			.andExpect(jsonPath("$.order.creditVnd").value(0));

		assertThat(read(status, "$.order.code")).isNotEqualTo(first);
		assertThat(jdbc.queryForObject("select cancel_reason from payment_order where code = ?", String.class, first))
			.isEqualTo("replaced");
	}

	@Test
	void givenOpenMaxOrderWithCredit_whenProRevokedThenOldQrPaid_thenPricePaidHonoured_noFreeTime() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		ResultActions created = order(member, "MAX_1M");
		long proId = ((Number) rows(member, "PRO").getFirst().get("id")).longValue();
		tx.executeWithoutResult(s -> entitlements.revokeEntitlement(proId, null, "refund"));

		sepay(read(created, "$.code"), Integer.parseInt(read(created, "$.amountVnd")))
			.andExpect(jsonPath("$.result").value("CONFIRMED"));

		AccessTimeline t = timeline(member);
		assertThat(t.max()).isTrue();
		assertThat(t.proAfterMax()).isFalse();
		assertThat(rows(member, "PRO").getFirst().get("revoked_at")).isNotNull();
	}

	// --- 7. lifetime Pro unchanged -----------------------------------------------------------------------------------

	@Test
	void givenLifetimePro_thenNoCredit_20PercentOffAsBefore() throws Exception {
		AppUser member = existingUser();
		grant(member, null);

		getAs(member, "/api/pro/status")
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit").value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.nullValue())))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].maxDiscount.priceVnd").value(199_000))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].keep.lifetime").value(true));
		order(member, "MAX_3M").andExpect(jsonPath("$.amountVnd").value(199_000)).andExpect(jsonPath("$.creditVnd").value(0));
	}

}
