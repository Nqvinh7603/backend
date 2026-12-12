package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.domain.AccessTimeline;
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
 * Max upgrade credit for the Pro + notebooks combo (owner decision 12/12/2026): only the combo's Pro portion counts,
 * {@code paid × PRO_3M list ÷ (PRO_3M list + NB_ALL list)} at today's list prices, prorated by remaining days like paid
 * Pro; the combo's Pro is used up when Max is paid and the notebooks stay owned. Paid through the SePay webhook.
 */
@Import(ProMaxTest.ClockConfig.class)
@TestPropertySource(properties = "app.notebook.public=true")
class MaxComboCreditTest extends ProSupport {

	private static final int COMBO_PRICE = 179_000;

	private static final int PRO_LIST = 109_000;

	private static final int NOTEBOOKS_LIST = 99_000;

	@Autowired
	ProMaxTest.MovableClock clock;

	@Autowired
	CacheManager caches;

	@BeforeEach
	void maxAndComboOnSale() {
		jdbc.update("update pro_promo set active = false");
		jdbc.update("update pro_plan set active = true where code like 'MAX_%'");
		jdbc.update("update pro_plan set price_vnd = 99000 where code = 'MAX_1M'");
		jdbc.update("update pro_plan set price_vnd = 249000 where code = 'MAX_3M'");
		jdbc.update("update pro_plan set price_vnd = ?, next_price_vnd = null, next_price_from = null where code = 'PRO_3M'",
				PRO_LIST);
		jdbc.update("update pro_plan set price_vnd = ?, next_price_vnd = null, next_price_from = null where code = 'NB_ALL'",
				NOTEBOOKS_LIST);
		jdbc.update("update pro_plan set price_vnd = ?, available_from = null where code = ?", COMBO_PRICE,
				ProCombo.CODE);
		setFlag("pro_max", "EVERYONE");
		caches.getCache(PaymentService.PLANS_CACHE).clear();
	}

	@AfterEach
	void restore() {
		clock.reset();
		setFlag("pro_max", "STAFF");
		jdbc.update("update pro_plan set available_from = timestamptz '2026-12-12 17:00:00+00' where code = ?",
				ProCombo.CODE);
		jdbc.update("update pro_promo set active = true");
		caches.getCache(PaymentService.PLANS_CACHE).clear();
	}

	private ResultActions order(AppUser user, String plan) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\"}");
	}

	private ResultActions sepay(String code, int amount) throws Exception {
		String body = "{\"id\":" + Math.abs(UUID.randomUUID().getMostSignificantBits() % 1_000_000_000L)
				+ ",\"gateway\":\"MBBank\",\"transferType\":\"in\",\"transferAmount\":" + amount
				+ ",\"code\":null,\"content\":\"MBVCB.1 " + code + " FT\",\"referenceCode\":\"FT" + code + "\"}";
		return mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON)
			.content(body));
	}

	private String buy(AppUser user, String plan) throws Exception {
		ResultActions created = order(user, plan);
		String code = read(created, "$.code");
		sepay(code, Integer.parseInt(read(created, "$.amountVnd"))).andExpect(jsonPath("$.result").value("CONFIRMED"));
		return code;
	}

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

	/** The combo's Pro portion bought {@code ago} days before now: [remaining days, credit]. */
	private long[] expectedCredit(Map<String, Object> pro, int ago) {
		int share = (int) ((long) COMBO_PRICE * PRO_LIST / (PRO_LIST + NOTEBOOKS_LIST)); // 93.802đ
		Instant start = at(pro.get("starts_at"));
		long total = days(start, start.atOffset(ZoneOffset.UTC).plusMonths(3).toInstant());
		long remaining = total - ago;
		return new long[] { remaining, (long) share * remaining / total };
	}

	/**
	 * Given a member who paid the 179.000đ combo 10 days ago, when they check out Max 3 tháng, then the credit is the
	 * combo's Pro portion (93.798đ) prorated by remaining days, marked as a combo credit, and the order carries it.
	 */
	@Test
	void givenCombo_bought10DaysAgo_whenChecksOutMax_thenProPortionCredited() throws Exception {
		AppUser member = existingUser();
		buy(member, ProCombo.CODE);
		clock.advance(Duration.ofDays(10));
		long[] credit = expectedCredit(rows(member, "PRO").getFirst(), 10);
		int pay = 249_000 - (int) credit[1];

		getAs(member, "/api/pro/status")
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit.days").value((int) credit[0]))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit.valueVnd").value((int) credit[1]))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit.payVnd").value(pay))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].credit.combo").value(true));

		order(member, "MAX_3M").andExpect(jsonPath("$.amountVnd").value(pay))
			.andExpect(jsonPath("$.creditVnd").value((int) credit[1]))
			.andExpect(jsonPath("$.creditDays").value((int) credit[0]));
	}

	/**
	 * Given a combo member, when the Max order is paid over SePay, then the combo's Pro ends at the Max start (used up,
	 * nothing resumes after Max) and all six notebooks are still owned.
	 */
	@Test
	void givenCombo_whenMaxPaid_thenComboProUsedUp_notebooksKept() throws Exception {
		AppUser member = existingUser();
		buy(member, ProCombo.CODE);
		List<String> notebooksBefore = jdbc.queryForList(
				"select notebook from notebook_entitlement where user_id = ? order by notebook", String.class, member.id());
		clock.advance(Duration.ofDays(10));

		buy(member, "MAX_1M");

		Map<String, Object> max = rows(member, "MAX").getFirst();
		Map<String, Object> pro = rows(member, "PRO").getFirst();
		assertThat(at(pro.get("expires_at"))).isEqualTo(at(max.get("starts_at")));
		AccessTimeline t = entitlements.timeline(member.id());
		assertThat(t.max()).isTrue();
		assertThat(t.proAfterMax()).isFalse();
		assertThat(notebooksBefore).hasSize(6);
		assertThat(jdbc.queryForList("select notebook from notebook_entitlement where user_id = ? order by notebook",
				String.class, member.id())).isEqualTo(notebooksBefore);
	}

	/** Given a member who only bought notebooks (no combo), then Max gets no credit. */
	@Test
	void givenNotebooksOnly_whenChecksOutMax_thenNoCredit() throws Exception {
		AppUser member = existingUser();
		jdbc.update("update pro_plan set available_from = null where code = 'NB_ALL'");
		try {
			caches.getCache(PaymentService.PLANS_CACHE).clear();
			buy(member, "NB_ALL");
			order(member, "MAX_1M").andExpect(jsonPath("$.amountVnd").value(99_000))
				.andExpect(jsonPath("$.creditVnd").value(0));
		}
		finally {
			jdbc.update("update pro_plan set available_from = timestamptz '9999-01-01 00:00:00+00' where code = 'NB_ALL'");
		}
	}

}
