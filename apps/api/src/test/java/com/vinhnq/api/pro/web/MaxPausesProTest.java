package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.PlanTier;
import com.vinhnq.api.pro.domain.ProCombo;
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
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Buying Max never cuts Pro (owner decision 22/12/2026): Pro of every kind pauses while Max runs and resumes after it
 * with the same days left; no Pro value comes off the Max price. Orders are paid through the SePay webhook.
 */
@Import(ProMaxTest.ClockConfig.class)
@TestPropertySource(properties = "app.notebook.public=true")
class MaxPausesProTest extends ProSupport {

	@Autowired
	ProMaxTest.MovableClock clock;

	@Autowired
	CacheManager caches;

	@BeforeEach
	void plansOnSale() {
		jdbc.update("update pro_promo set active = false");
		jdbc.update("update pro_plan set active = true where code like 'MAX_%'");
		price("MAX_1M", 99_000);
		price("MAX_3M", 249_000);
		price("PRO_3M", 69_000);
		price("PRO_12M", 249_000);
		price("NB_ALL", 99_000);
		price(ProCombo.CODE, 179_000);
		jdbc.update("update pro_plan set active = true, available_from = null where code in ('PRO_3M', 'PRO_12M', ?)",
				ProCombo.CODE);
		setFlag("pro_max", "EVERYONE");
		caches.getCache(PaymentService.PLANS_CACHE).clear();
	}

	@AfterEach
	void restore() {
		clock.reset();
		setFlag("pro_max", "STAFF");
		jdbc.update("update pro_max_launch set launched_at = null");
		jdbc.update("update pro_voucher set active = false, starts_at = null, ends_at = null where code = 'MAXLAUNCH'");
		jdbc.update("update pro_plan set available_from = timestamptz '2026-12-12 17:00:00+00' where code = ?",
				ProCombo.CODE);
		jdbc.update("update pro_promo set active = true");
		caches.getCache(PaymentService.PLANS_CACHE).clear();
	}

	// --- helpers ---------------------------------------------------------------------------------------------

	private void price(String plan, int vnd) {
		jdbc.update("update pro_plan set price_vnd = ?, next_price_vnd = null, next_price_from = null where code = ?", vnd,
				plan);
	}

	private void launchOffer() {
		jdbc.update("update pro_voucher set active = true, starts_at = now() - interval '1 hour',"
				+ " ends_at = now() + interval '60 days' where code = 'MAXLAUNCH'");
		jdbc.update("update pro_max_launch set launched_at = now() - interval '1 hour'");
	}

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

	/** Orders {@code plan} and pays it over the bank feed; @return the order code. */
	private String buy(AppUser user, String plan) throws Exception {
		ResultActions created = order(user, plan);
		String code = read(created, "$.code");
		sepay(code, Integer.parseInt(read(created, "$.amountVnd"))).andExpect(jsonPath("$.result").value("CONFIRMED"));
		return code;
	}

	private List<Map<String, Object>> rows(AppUser user, String plan) {
		return jdbc.queryForList("""
				select id, starts_at, expires_at, source, revoked_at from entitlement
				where user_id = ? and plan = ? order by starts_at, id""", user.id(), plan);
	}

	private static Instant at(Object timestamp) {
		return timestamp == null ? null : ((Timestamp) timestamp).toInstant();
	}

	private static Instant plusMonths(Instant from, int months) {
		return from.atOffset(ZoneOffset.UTC).plusMonths(months).toInstant();
	}

	private AccessTimeline timeline(AppUser user) {
		return entitlements.timeline(user.id());
	}

	/** Pro time left from now, in the entitlement ledger (time covered twice counts once). */
	private Duration proLeft(AppUser user) {
		AccessTimeline t = timeline(user);
		return t.max() ? Duration.between(t.maxUntil(), t.proAfterMax() ? t.proAfterMaxUntil() : t.maxUntil())
				: t.active() ? Duration.between(t.now(), t.accessUntil()) : Duration.ZERO;
	}

	/** What is left once {@code before} was read a moment ago: the test's own running time is not a loss. */
	private void assertNothingLost(AppUser user, Duration before) {
		assertThat(proLeft(user)).isCloseTo(before, Duration.ofMinutes(5));
	}

	// --- paid Pro ----------------------------------------------------------------------------------------------

	@Test
	void givenFreshPro12M_whenBuysMax1M_thenPaysListPrice_andAll12MonthsResumeAfterMax() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_12M");
		Instant proEnd = at(rows(member, "PRO").getFirst().get("expires_at"));
		Duration before = proLeft(member);

		order(member, "MAX_1M").andExpect(jsonPath("$.amountVnd").value(99_000))
			.andExpect(jsonPath("$.regularPriceVnd").value(99_000))
			.andExpect(jsonPath("$.creditVnd").value(0))
			.andExpect(jsonPath("$.creditDays").value(0));
		buy(member, "MAX_1M");

		Map<String, Object> max = rows(member, "MAX").getFirst();
		Map<String, Object> pro = rows(member, "PRO").getFirst();
		Instant maxStart = at(max.get("starts_at"));
		Instant maxEnd = at(max.get("expires_at"));
		assertThat(maxEnd).isEqualTo(plusMonths(maxStart, 1));
		assertThat(pro.get("revoked_at")).isNull();
		assertThat(at(pro.get("expires_at"))).isEqualTo(proEnd.plus(Duration.between(maxStart, maxEnd)));
		assertNothingLost(member, before);

		clock.advance(Duration.between(maxStart, maxEnd).plusDays(1));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.tier").value("PRO"));
		assertThat(timeline(member).max()).isFalse();
		assertThat(timeline(member).accessUntil()).isEqualTo(at(pro.get("expires_at")));
	}

	@Test
	void givenPro3MAt69k_whenBuysMaxWithTheLaunchVoucher_thenOnlyTheVoucherLowersThePrice_andProPauses()
			throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		clock.advance(Duration.ofDays(10));
		launchOffer();
		Duration before = proLeft(member);
		int days = (int) Math.round(before.toSeconds() / 86_400.0);

		getAs(member, "/api/pro/status")
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].maxDiscount.priceVnd").value(174_000))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].keep.days").value(days))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit").isEmpty());
		order(member, "MAX_3M").andExpect(jsonPath("$.amountVnd").value(174_000))
			.andExpect(jsonPath("$.voucherCode").value("MAXLAUNCH"))
			.andExpect(jsonPath("$.creditVnd").value(0));
		buy(member, "MAX_3M");

		assertNothingLost(member, before);
		assertThat(timeline(member).frozenProDays()).isEqualTo(days);
	}

	// --- gifted, combo, lifetime ---------------------------------------------------------------------------------

	@Test
	void givenGiftedAndPaidPro_whenBuysMax_thenBothPauseInOrder_andTheSumOfDaysIsKept() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		tx.executeWithoutResult(s -> entitlements.grantDays(member.id(), EntitlementSource.GIFT, 20, "gift"));
		clock.advance(Duration.ofDays(10));
		Duration before = proLeft(member);

		buy(member, "MAX_1M");

		List<Map<String, Object>> pro = rows(member, "PRO");
		assertThat(pro).hasSize(2).allSatisfy(r -> assertThat(r.get("revoked_at")).isNull());
		// The gift still follows the paid period without a gap, for its full 20 days.
		assertThat(at(pro.get(1).get("starts_at"))).isEqualTo(at(pro.get(0).get("expires_at")));
		assertThat(at(pro.get(1).get("expires_at"))).isEqualTo(at(pro.get(1).get("starts_at")).plus(Duration.ofDays(20)));
		assertNothingLost(member, before);
	}

	@Test
	void givenCombo_whenBuysMax_thenListPrice_comboProPauses_andNotebooksStay() throws Exception {
		AppUser member = existingUser();
		buy(member, ProCombo.CODE);
		List<String> notebooks = notebooks(member);
		clock.advance(Duration.ofDays(10));
		Duration before = proLeft(member);

		order(member, "MAX_3M").andExpect(jsonPath("$.amountVnd").value(249_000)).andExpect(jsonPath("$.creditVnd").value(0));
		buy(member, "MAX_3M");

		assertNothingLost(member, before);
		assertThat(notebooks).isNotEmpty();
		assertThat(notebooks(member)).isEqualTo(notebooks);
	}

	private List<String> notebooks(AppUser user) {
		return jdbc.queryForList("select notebook from notebook_entitlement where user_id = ? order by notebook",
				String.class, user.id());
	}

	@Test
	void givenLifetimePro_whenBuysMax_thenLifetimeDiscountAsBefore_andLifetimeStays() throws Exception {
		AppUser member = existingUser();
		grant(member, null);

		getAs(member, "/api/pro/status")
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].maxDiscount.priceVnd").value(199_000))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].keep.lifetime").value(true));
		order(member, "MAX_3M").andExpect(jsonPath("$.amountVnd").value(199_000));
		buy(member, "MAX_3M");

		assertThat(rows(member, "PRO").getFirst().get("expires_at")).isNull();
		assertThat(timeline(member).proAfterMaxLifetime()).isTrue();
	}

	// --- during Max --------------------------------------------------------------------------------------------------

	@Test
	void givenActiveMax_whenProIsRenewed_thenItQueuesAfterMaxAndThePausedPro() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		buy(member, "MAX_1M");
		clock.advance(Duration.ofDays(5));
		Instant pausedEnd = at(rows(member, "PRO").getFirst().get("expires_at"));

		buy(member, "PRO_12M");

		Map<String, Object> renewed = rows(member, "PRO").getLast();
		assertThat(at(renewed.get("starts_at"))).isEqualTo(pausedEnd);
		assertThat(at(renewed.get("expires_at"))).isEqualTo(plusMonths(pausedEnd, 12));
		assertThat(timeline(member).max()).isTrue();
	}

	@Test
	void givenActiveMaxAndPausedPro_whenMaxIsBoughtAgain_thenMaxIsAppended_andProKeepsItsDays() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		buy(member, "MAX_1M");
		clock.advance(Duration.ofDays(5));
		Duration paused = proLeft(member);
		Instant firstMaxEnd = timeline(member).maxUntil();

		order(member, "MAX_1M").andExpect(jsonPath("$.amountVnd").value(99_000));
		buy(member, "MAX_1M");

		List<Map<String, Object>> max = rows(member, "MAX");
		assertThat(max).hasSize(2);
		assertThat(at(max.get(1).get("starts_at"))).isEqualTo(firstMaxEnd);
		assertThat(timeline(member).maxUntil()).isEqualTo(plusMonths(firstMaxEnd, 1));
		// Exact here: the paused time does not run, so nothing depends on when this was read.
		assertThat(proLeft(member)).isEqualTo(paused);
	}

	// --- idempotency and orders of the old rule -----------------------------------------------------------------------

	@Test
	void givenPaidMaxOrder_whenTheWebhookRepeats_thenProIsPausedOnlyOnce() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		String code = buy(member, "MAX_1M");
		List<Map<String, Object>> pro = rows(member, "PRO");

		sepay(code, 99_000).andExpect(jsonPath("$.result").value("DUPLICATE"));
		long orderId = jdbc.queryForObject("select id from payment_order where code = ?", Long.class, code);
		tx.executeWithoutResult(s -> entitlements.grantMax(member.id(), EntitlementSource.PAYMENT, 1, 0, orderId, null,
				"again"));

		assertThat(rows(member, "PRO")).isEqualTo(pro);
		assertThat(rows(member, "MAX")).hasSize(1);
	}

	/** Turns the member's open Max order into one made under the old rule: Pro taken off the price. */
	private String oldCreditedOrder(AppUser member) throws Exception {
		String code = read(order(member, "MAX_1M"), "$.code");
		long pro = ((Number) rows(member, "PRO").getFirst().get("id")).longValue();
		jdbc.update("update payment_order set amount_vnd = 1000, credit_vnd = 98000, credit_days = 365,"
				+ " credit_entitlements = array[?]::bigint[] where code = ?", pro, code);
		return code;
	}

	@Test
	void givenOpenMaxOrderPricedWithTheOldCredit_whenCheckoutOpens_thenReplacedAtTodaysPrice() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_12M");
		String old = oldCreditedOrder(member);

		ResultActions status = getAs(member, "/api/pro/status").andExpect(jsonPath("$.order.amountVnd").value(99_000))
			.andExpect(jsonPath("$.order.creditVnd").value(0));

		assertThat(read(status, "$.order.code")).isNotEqualTo(old);
		assertThat(jdbc.queryForObject("select cancel_reason from payment_order where code = ?", String.class, old))
			.isEqualTo("replaced");
	}

	@Test
	void givenOldCreditedOrder_whenItsQrIsPaidAnyway_thenMaxIsGranted_proIsNotCut_andAdminStillSeesTheCredit()
			throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_12M");
		String old = oldCreditedOrder(member);
		Duration before = proLeft(member);

		sepay(old, 1_000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		assertThat(timeline(member).max()).isTrue();
		assertNothingLost(member, before);
		getAs(admin(), "/api/admin/pro/orders?q=" + old).andExpect(jsonPath("$.items[0].creditVnd").value(98_000))
			.andExpect(jsonPath("$.items[0].creditDays").value(365))
			.andExpect(jsonPath("$.items[0].amountVnd").value(1_000));
	}

	@Test
	void givenProEndMailAlreadySent_whenMaxPausesPro_thenTheNewEndGetsItsOwnMail() throws Exception {
		AppUser member = existingUser();
		buy(member, "PRO_3M");
		jdbc.update("update entitlement set expiry_notified_at = now() where user_id = ?", member.id());

		tx.executeWithoutResult(s -> entitlements.grantDays(member.id(), PlanTier.MAX, EntitlementSource.GIFT, 7, "gift"));

		assertThat(jdbc.queryForObject(
				"select expiry_notified_at from entitlement where user_id = ? and plan = 'PRO'", Timestamp.class,
				member.id()))
			.isNull();
	}

}
