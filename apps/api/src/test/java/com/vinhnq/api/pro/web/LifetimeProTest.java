package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Lifetime Pro (PRO_LIFE): no end date, replaces time-limited Pro, blocks further orders, vouchers stay per plan. */
class LifetimeProTest extends ProSupport {

	@BeforeEach
	void promoOff() {
		jdbc.update("update pro_promo set active = false, plan_code = 'PRO_3M', price_vnd = 49000, cap = 100, ends_on = null, starts_on = null");
		jdbc.update("update pro_plan set price_vnd = 79000, months = 3, active = true where code = 'PRO_3M'");
		jdbc.update("update pro_plan set price_vnd = 299000, active = true where code = 'PRO_LIFE'");
	}

	@AfterEach
	void promoDefault() {
		jdbc.update("update pro_promo set active = true");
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

	private List<Map<String, Object>> liveEntitlements(AppUser user) {
		return jdbc.queryForList("select source, expires_at from entitlement where user_id = ? and revoked_at is null",
				user.id());
	}

	@Test
	void givenPlans_thenLifetimePlanListedForGuests_andInAdminEditor() throws Exception {
		mvc.perform(get("/api/pro/plans").param("locale", "vi"))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')].name").value("Pro trọn đời"))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')].priceVnd").value(299000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')].lifetime").value(true))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].lifetime").value(false));
		mvc.perform(get("/api/pro/plans").param("locale", "en"))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')].name").value("Lifetime Pro"));
		getAs(admin(), "/api/admin/pro/plans").andExpect(jsonPath("$[?(@.code == 'PRO_LIFE')].lifetime").value(true));
	}

	@Test
	void givenThreeMonthPro_whenSepayConfirmsLifetime_thenNullExpiry_replacesTimeLimited_andFurtherOrdersBlocked()
			throws Exception {
		AppUser member = existingUser();
		String first = read(order(member, "PRO_3M"), "$.code");
		sepay(first, 79000).andExpect(jsonPath("$.result").value("CONFIRMED"));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.lifetime").value(false))
			.andExpect(jsonPath("$.entitlement.expiresAt").isNotEmpty());

		String life = read(order(member, "PRO_LIFE").andExpect(jsonPath("$.lifetime").value(true))
			.andExpect(jsonPath("$.amountVnd").value(299000)), "$.code");
		sepay(life, 299000).andExpect(jsonPath("$.result").value("CONFIRMED"));
		sepay(life, 299000).andExpect(jsonPath("$.result").value("DUPLICATE"));

		List<Map<String, Object>> live = liveEntitlements(member);
		assertThat(live).hasSize(1);
		assertThat(live.getFirst().get("expires_at")).isNull();
		assertThat(live.getFirst().get("source")).isEqualTo("PAYMENT");
		assertThat(jdbc.queryForObject("select revoke_reason from entitlement where user_id = ? and revoked_at is not null",
				String.class, member.id())).startsWith("replaced by lifetime Pro");

		getAs(member, "/api/pro/status").andExpect(jsonPath("$.tier").value("PRO"))
			.andExpect(jsonPath("$.lifetime").value(true))
			.andExpect(jsonPath("$.entitlement.source").value("PAYMENT"))
			.andExpect(jsonPath("$.entitlement.expiresAt").doesNotExist());
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO")).andExpect(jsonPath("$.proExpiresAt").doesNotExist());

		for (String plan : List.of("PRO_3M", "PRO_12M", "PRO_LIFE")) {
			order(member, plan).andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("already_lifetime"))
				.andExpect(jsonPath("$.detail").value("Bạn đã có Pro trọn đời"));
		}
		lastMailTo(member.email());
	}

	@Test
	void givenAdminConfirm_whenLifetimeOrder_thenNoEndDate() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_LIFE"), "$.code");
		postJson(admin(), "/api/admin/pro/orders/" + code + "/confirm", bankRef(code)).andExpect(status().isOk());
		assertThat(liveEntitlements(member)).singleElement().satisfies(e -> assertThat(e.get("expires_at")).isNull());
		assertThat(lastMailTo(member.email()).text()).contains("không thời hạn");
	}

	@Test
	void givenVoucherForThreeMonthsOnly_thenItDoesNotApplyToLifetime() throws Exception {
		String code = ("LV" + UUID.randomUUID().toString().replace("-", "").substring(0, 8)).toUpperCase();
		jdbc.update("insert into pro_voucher (code, percent_off, plan_codes) values (?, 20, 'PRO_3M')", code);
		AppUser member = existingUser();
		getAs(member, "/api/pro/vouchers/" + code)
			.andExpect(jsonPath("$.plans[?(@.plan == 'PRO_LIFE')].error").value("voucher_plan"))
			.andExpect(jsonPath("$.plans[?(@.plan == 'PRO_3M')].applied").value("voucher"));
		postJson(member, "/api/pro/orders", "{\"plan\":\"PRO_LIFE\",\"voucher\":\"" + code + "\"}")
			.andExpect(status().isUnprocessableEntity());
	}

}
