package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.domain.Notebook;
import com.vinhnq.api.pro.domain.ProCombo;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.CacheManager;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Combo "Pro 3 tháng + trọn bộ sổ tay" (V59, {@link ProCombo}): one order, paid over SePay, grants 3 months of Pro
 * and every notebook. Notebooks launched; the combo's 13/12/2026 start is lifted for the test (real clock).
 */
@TestPropertySource(properties = "app.notebook.public=true")
class ComboPurchaseTest extends ProSupport {

	@Autowired
	CacheManager caches;

	/** The auto-applied codes (NOEL69K…) are off unless a test turns one on: their dates run on the real clock. */
	private List<String> codesOff;

	@BeforeEach
	void onSale() {
		codesOff = jdbc.queryForList("update pro_voucher set active = false where active returning code", String.class);
		jdbc.update("update pro_promo set active = false");
		jdbc.update("update pro_plan set available_from = null where code = ?", ProCombo.CODE);
		caches.getCache(PaymentService.PLANS_CACHE).clear();
	}

	@AfterEach
	void back() {
		jdbc.update("update pro_voucher set active = true where code = any(?)", (Object) codesOff.toArray(String[]::new));
		jdbc.update("update pro_promo set active = true");
		jdbc.update("update pro_plan set available_from = timestamptz '2026-12-12 17:00:00+00' where code = ?",
				ProCombo.CODE);
		caches.getCache(PaymentService.PLANS_CACHE).clear();
	}

	private ResultActions order(AppUser user, String voucher) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + ProCombo.CODE + "\",\"voucher\":" + json(voucher) + "}");
	}

	private ResultActions sepay(String code, int amount) throws Exception {
		String body = "{\"id\":" + Math.abs(UUID.randomUUID().getMostSignificantBits() % 1_000_000_000L)
				+ ",\"gateway\":\"MBBank\",\"transferType\":\"in\",\"transferAmount\":" + amount
				+ ",\"code\":null,\"content\":\"MBVCB.1 " + code + " FT\",\"referenceCode\":\"FT" + code + "\"}";
		return mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON)
			.content(body));
	}

	private String buy(AppUser user) throws Exception {
		ResultActions created = order(user, null).andExpect(status().isCreated());
		String code = read(created, "$.code");
		sepay(code, Integer.parseInt(read(created, "$.amountVnd"))).andExpect(jsonPath("$.result").value("CONFIRMED"));
		return code;
	}

	private List<String> owned(AppUser user) {
		return jdbc.queryForList("select notebook from notebook_entitlement where user_id = ? order by notebook",
				String.class, user.id());
	}

	private int planPrice(String code) {
		return jdbc.queryForObject("""
				select case when next_price_from is not null and next_price_from <= now() then next_price_vnd
				            else price_vnd end from pro_plan where code = ?""", Integer.class, code);
	}

	/** The "payment received" mail naming the combo (sent after the commit by a listener: polled up to 5 s). */
	private int comboMails(AppUser user) throws InterruptedException {
		int found = 0;
		for (int i = 0; i < 50 && found == 0; i++) {
			found = jdbc.queryForObject("""
					select count(*) from mail_outbox where kind = 'pro_payment_confirmed' and recipient = ?
					  and subject like '%Pro 3 tháng + trọn bộ sổ tay%' and text_body like '%trọn bộ sổ tay%'""",
					Integer.class, user.email());
			if (found == 0) {
				Thread.sleep(100);
			}
		}
		return found;
	}

	private static Instant plusMonths(Instant at, int months) {
		return at.atOffset(ZoneOffset.UTC).plusMonths(months).toInstant();
	}

	/**
	 * Given a member without Pro, when they order the combo and the money arrives over SePay, then the order is a
	 * 179.000đ COMBO order of 3 months, they have Pro for 3 months and own all six notebooks, and one mail names both.
	 */
	@Test
	void givenFreeMember_whenBuysComboOverSepay_thenPro3MonthsAndAllNotebooks() throws Exception {
		AppUser member = existingUser();
		Instant before = Instant.now();

		ResultActions created = order(member, null).andExpect(status().isCreated())
			.andExpect(jsonPath("$.plan").value(ProCombo.CODE))
			.andExpect(jsonPath("$.amountVnd").value(179000))
			.andExpect(jsonPath("$.months").value(3))
			.andExpect(jsonPath("$.tier").value("COMBO"))
			.andExpect(jsonPath("$.notebook").value("all"))
			.andExpect(jsonPath("$.voucherCode").doesNotExist());
		String code = read(created, "$.code");
		sepay(code, 179000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		assertThat(owned(member)).containsExactlyInAnyOrderElementsOf(Notebook.ids()).hasSize(7);
		Instant end = entitlements.status(member.id()).expiresAt();
		assertThat(end).isBetween(plusMonths(before, 3), plusMonths(Instant.now(), 3));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.tier").value("PRO"))
			.andExpect(jsonPath("$.combo").doesNotExist());
		assertThat(comboMails(member)).isEqualTo(1);
		getAs(admin(), "/api/admin/notebooks/grants?userId=" + member.id())
			.andExpect(jsonPath("$[0].orderCode").value(code));
	}

	/** Given a member with Pro for 40 more days, when they buy the combo, then 3 months are added after that end. */
	@Test
	void givenProMember_whenBuysCombo_thenProIsExtendedBy3Months() throws Exception {
		AppUser member = existingUser();
		grant(member, Instant.now().plus(Duration.ofDays(40)));
		Instant before = entitlements.status(member.id()).expiresAt();

		buy(member);

		assertThat(entitlements.status(member.id()).expiresAt()).isEqualTo(plusMonths(before, 3));
		assertThat(owned(member)).hasSize(7);
	}

	/**
	 * Given a voucher naming the combo, a voucher for every Pro plan and the auto-applied RAMAT, when a member orders
	 * the combo with or without a code, then no voucher applies: a code is refused (voucher_plan), no code gives 179k.
	 */
	@Test
	void givenVouchers_whenOrderingCombo_thenNoneApplies() throws Exception {
		jdbc.update("delete from pro_voucher where code in ('COMBO20', 'ALLPRO', 'RAMAT')");
		try {
			jdbc.update("insert into pro_voucher (code, percent_off, plan_codes) values ('COMBO20', 20, ?)",
					ProCombo.CODE + ",PRO_3M");
			jdbc.update("insert into pro_voucher (code, amount_off_vnd) values ('ALLPRO', 20000)");
			jdbc.update("insert into pro_voucher (code, amount_off_vnd, plan_codes, ends_at, per_user_limit) values "
					+ "('RAMAT', 40000, ?, now() + interval '1 day', 1)", "PRO_3M," + ProCombo.CODE);
			AppUser member = existingUser();

			order(member, "COMBO20").andExpect(status().isUnprocessableEntity())
				.andExpect(jsonPath("$.error").value("voucher_plan"));
			order(member, "ALLPRO").andExpect(status().isUnprocessableEntity())
				.andExpect(jsonPath("$.error").value("voucher_plan"));
			order(member, null).andExpect(status().isCreated())
				.andExpect(jsonPath("$.amountVnd").value(179000))
				.andExpect(jsonPath("$.voucherCode").doesNotExist());
			// The voucher quote never lists the combo either.
			getAs(member, "/api/pro/vouchers/COMBO20").andExpect(status().isOk())
				.andExpect(jsonPath("$.plans[*].plan", Matchers.not(Matchers.hasItem(ProCombo.CODE))));
		}
		finally {
			jdbc.update("delete from pro_voucher where code in ('COMBO20', 'ALLPRO', 'RAMAT')");
		}
	}

	/**
	 * Given a member who owns some notebooks, the combo still costs 179k (nothing deducted); given one who owns all
	 * six, it is not offered (status / catalog) and ordering it is 409 notebook_owned.
	 */
	@Test
	void givenOwnedNotebooks_thenSamePrice_andOwnerOfAllIsNotOffered() throws Exception {
		AppUser some = existingUser();
		postJson(admin(), "/api/admin/notebooks/grants", "{\"email\":" + json(some.email()) + ",\"notebook\":\"spring\"}")
			.andExpect(status().isCreated());
		getAs(some, "/api/pro/status").andExpect(jsonPath("$.combo.priceVnd").value(179000));
		order(some, null).andExpect(status().isCreated()).andExpect(jsonPath("$.amountVnd").value(179000));

		AppUser all = existingUser();
		postJson(admin(), "/api/admin/notebooks/grants", "{\"email\":" + json(all.email()) + ",\"notebook\":\"all\"}")
			.andExpect(status().isCreated());
		getAs(all, "/api/pro/status").andExpect(jsonPath("$.combo").doesNotExist());
		getAs(all, "/api/notebooks/catalog").andExpect(jsonPath("$.proCombo").doesNotExist());
		order(all, null).andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("notebook_owned"));
	}

	/** Given lifetime Pro, the combo is not offered and ordering it is 409 already_lifetime. */
	@Test
	void givenLifetimePro_thenComboNotOffered() throws Exception {
		AppUser member = proUser();

		getAs(member, "/api/pro/status").andExpect(jsonPath("$.combo").doesNotExist());
		order(member, null).andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("already_lifetime"));
	}

	/**
	 * Given notebooks are launched, guests see the combo with its saving against PRO_3M + NB_ALL bought apart, on the
	 * Pro price list (beside the plans, not in them) and on the notebook catalog (beside the six-notebook combo).
	 */
	@Test
	void givenGuest_thenComboPriceAndSavingArePublic() throws Exception {
		int separate = planPrice("PRO_3M") + planPrice(Notebook.ALL_PLAN);

		mvc.perform(get("/api/pro/plans?locale=vi")).andExpect(status().isOk())
			.andExpect(jsonPath("$.combo.code").value(ProCombo.CODE))
			.andExpect(jsonPath("$.combo.name").value("Pro 3 tháng + trọn bộ sổ tay"))
			.andExpect(jsonPath("$.combo.priceVnd").value(179000))
			.andExpect(jsonPath("$.combo.months").value(3))
			.andExpect(jsonPath("$.combo.separateVnd").value(separate))
			.andExpect(jsonPath("$.combo.savingVnd").value(Math.max(0, separate - 179000)))
			.andExpect(jsonPath("$.plans[*].code", Matchers.not(Matchers.hasItem(ProCombo.CODE))));
		mvc.perform(get("/api/notebooks/catalog?locale=en")).andExpect(status().isOk())
			.andExpect(jsonPath("$.notebooks.length()").value(7))
			.andExpect(jsonPath("$.combo.plan").value(Notebook.ALL_PLAN))
			.andExpect(jsonPath("$.proCombo.code").value(ProCombo.CODE))
			.andExpect(jsonPath("$.proCombo.name").value("Pro 3 months + all notebooks"));
	}

	/**
	 * Given a code checkout applies by itself makes PRO_3M cheap, buying apart is counted at that price for guests and
	 * members alike: no saving is claimed, and a PRO_3M order really costs that much. The combo price stays.
	 */
	@Test
	void givenAutoAppliedDeal_thenSeparateUsesThePriceBuyersPay() throws Exception {
		Map<String, Object> dates = jdbc
			.queryForMap("select starts_at, ends_at from pro_voucher where code = 'NOEL69K'");
		jdbc.update("""
				update pro_voucher set active = true, amount_off_vnd = 50000, starts_at = now() - interval '1 day', ends_at = now() + interval '1 day'
				where code = 'NOEL69K'""");
		caches.getCache(PaymentService.PLANS_CACHE).clear();
		try {
			int pro = planPrice("PRO_3M") - 50000;
			int separate = pro + planPrice(Notebook.ALL_PLAN);
			AppUser member = existingUser();

			for (ResultActions response : List.of(mvc.perform(get("/api/pro/plans")), getAs(member, "/api/pro/status"))) {
				response.andExpect(jsonPath("$.combo.priceVnd").value(179000))
					.andExpect(jsonPath("$.combo.separateProVnd").value(pro))
					.andExpect(jsonPath("$.combo.separateVnd").value(separate))
					.andExpect(jsonPath("$.combo.savingVnd").value(Math.max(0, separate - 179000)));
			}
			getAs(member, "/api/notebooks/catalog").andExpect(jsonPath("$.proCombo.separateVnd").value(separate));
			postJson(member, "/api/pro/orders", "{\"plan\":\"PRO_3M\"}").andExpect(jsonPath("$.amountVnd").value(pro));
		}
		finally {
			jdbc.update("update pro_voucher set active = false, starts_at = ?, ends_at = ? where code = 'NOEL69K'",
					dates.get("starts_at"), dates.get("ends_at"));
		}
	}

	/** Given a notebook already owned, the other six bought apart cost less, and the saving says so. */
	@Test
	void givenOwnedNotebook_thenSeparateDeductsIt() throws Exception {
		AppUser member = existingUser();
		postJson(admin(), "/api/admin/notebooks/grants",
				"{\"email\":" + json(member.email()) + ",\"notebook\":\"spring\"}")
			.andExpect(status().isCreated());
		int separate = planPrice("PRO_3M") + planPrice(Notebook.ALL_PLAN) - planPrice(Notebook.planFor("spring").orElseThrow());

		getAs(member, "/api/pro/status").andExpect(jsonPath("$.combo.separateVnd").value(separate))
			.andExpect(jsonPath("$.combo.savingVnd").value(Math.max(0, separate - 179000)));
	}

	/** Given the combo's first day of sale (13/12/2026) is still ahead, it is neither shown nor orderable. */
	@Test
	void givenBeforeFirstDayOfSale_thenComboHidden() throws Exception {
		jdbc.update("update pro_plan set available_from = now() + interval '1 day' where code = ?", ProCombo.CODE);
		caches.getCache(PaymentService.PLANS_CACHE).clear();
		AppUser member = existingUser();

		getAs(member, "/api/pro/status").andExpect(jsonPath("$.combo").doesNotExist());
		mvc.perform(get("/api/pro/plans")).andExpect(jsonPath("$.combo").doesNotExist());
		order(member, null).andExpect(status().isBadRequest());
	}

}
