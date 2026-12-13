package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.domain.VietQrPayload;
import com.vinhnq.api.user.domain.AppUser;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Voucher codes: admin CRUD, checkout validation, pricing against the promo, and bank-feed matching. */
class VoucherTest extends ProSupport {

	private static final SecureRandom RANDOM = new SecureRandom();

	private AppUser admin;

	@BeforeEach
	void pricesAndPromoOff() {
		jdbc.update("update pro_promo set active = false, plan_code = 'PRO_3M', price_vnd = 49000, cap = 100000, ends_on = null, starts_on = null");
		jdbc.update("update pro_plan set price_vnd = 79000, months = 3, active = true where code = 'PRO_3M'");
		jdbc.update("update pro_plan set price_vnd = 199000, months = 12, active = true where code = 'PRO_12M'");
		admin = admin();
	}

	@AfterEach
	void promoDefault() {
		jdbc.update("update pro_promo set active = true");
	}

	/**
	 * Given a member opening /me/pro?voucher=CODE (the Threads link), when checkout's first order call already carries
	 * the voucher, then exactly one order exists, priced with the voucher, and no replaced order is left behind.
	 */
	@Test
	void givenCheckoutOpenedWithVoucher_whenFirstOrderCarriesIt_thenOneOrderAtVoucherPrice_noReplacedRow()
			throws Exception {
		String code = voucher("\"percentOff\":50");
		AppUser member = existingUser();

		String order = read(order(member, "PRO_3M", code).andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(39000))
			.andExpect(jsonPath("$.voucherCode").value(code)), "$.code");

		assertThat(jdbc.queryForList("select code from payment_order where user_id = ?", String.class, member.id()))
			.containsExactly(order);
		assertThat(jdbc.queryForObject(
				"select count(*) from payment_order where user_id = ? and cancel_reason = 'replaced'", Integer.class,
				member.id()))
			.isZero();
	}

	@Test
	void givenPercentVoucher_whenOrdering_thenDiscountedAmountAndQr_andSepayMatchesOnlyTheDiscountedAmount()
			throws Exception {
		String code = voucher("\"percentOff\":20");
		AppUser member = existingUser();

		getAs(member, "/api/pro/vouchers/" + code.toLowerCase()).andExpect(status().isOk())
			.andExpect(jsonPath("$.code").value(code))
			.andExpect(jsonPath("$.plans[0].plan").value("PRO_3M"))
			.andExpect(jsonPath("$.plans[0].regularVnd").value(79000))
			.andExpect(jsonPath("$.plans[0].voucherVnd").value(63000)) // 63 200 rounded down to whole thousands
			.andExpect(jsonPath("$.plans[0].finalVnd").value(63000))
			.andExpect(jsonPath("$.plans[0].applied").value("voucher"))
			.andExpect(jsonPath("$.plans[1].finalVnd").value(159000));
		ResultActions created = order(member, "PRO_3M", " " + code.toLowerCase() + " ").andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(63000))
			.andExpect(jsonPath("$.regularPriceVnd").value(79000))
			.andExpect(jsonPath("$.voucherCode").value(code))
			.andExpect(jsonPath("$.discount").value("voucher"))
			.andExpect(jsonPath("$.promo").value(false));
		String order = read(created, "$.code");
		assertThat(VietQrPayload.parse(read(created, "$.qrPayload")).get("54")).isEqualTo("63000");
		assertThat(jdbc.queryForObject("select voucher_code from payment_order where code = ?", String.class, order))
			.isEqualTo(code);
		// The same request again keeps the order; without the voucher too (an open order keeps its price).
		order(member, "PRO_3M", code).andExpect(status().isOk()).andExpect(jsonPath("$.code").value(order));
		order(member, "PRO_3M", null).andExpect(status().isOk()).andExpect(jsonPath("$.code").value(order));

		sepay(order, 79000, "FT" + order).andExpect(jsonPath("$.result").value("UNMATCHED"));
		sepay(order, 63000, "FT" + order + "B").andExpect(jsonPath("$.result").value("CONFIRMED"));
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO"));
		getAs(admin, "/api/admin/pro/vouchers").andExpect(status().isOk());
		assertThat(redemptions(code)).isEqualTo(1);
	}

	@Test
	void givenOpenOrder_whenAVoucherIsAdded_thenTheOrderIsReplacedAtTheNewPrice() throws Exception {
		String code = voucher("\"amountOffVnd\":30000");
		AppUser member = existingUser();
		String plain = read(order(member, "PRO_3M", null).andExpect(jsonPath("$.amountVnd").value(79000)), "$.code");

		String discounted = read(order(member, "PRO_3M", code).andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(49000)), "$.code");

		assertThat(discounted).isNotEqualTo(plain);
		assertThat(jdbc.queryForObject("select status from payment_order where code = ?", String.class, plain))
			.isEqualTo("CANCELLED");
	}

	/**
	 * Given the auto-applied launch voucher (RAMAT) is live and a member already holds an open order at the plain price,
	 * when checkout orders again without a code, then the order is replaced at the voucher price; once the voucher has
	 * ended, an order without a code is back to the plain price.
	 */
	@Test
	void givenAutoVoucher_whenOrderingWithoutCode_thenItIsApplied_andAPricierOpenOrderIsReplaced() throws Exception {
		jdbc.update("delete from pro_voucher where code = 'RAMAT'");
		try {
			AppUser member = existingUser();
			String plain = read(order(member, "PRO_12M", null).andExpect(jsonPath("$.amountVnd").value(199000)), "$.code");
			jdbc.update("insert into pro_voucher (code, amount_off_vnd, plan_codes, ends_at, per_user_limit) "
					+ "values ('RAMAT', 40000, 'PRO_3M', now() + interval '1 day', 1)");
			// RAMAT does not cover the 12-month plan: that open order stays as it is.
			order(member, "PRO_12M", null).andExpect(status().isOk()).andExpect(jsonPath("$.code").value(plain));

			String old = read(order(member, "PRO_3M", null).andExpect(jsonPath("$.amountVnd").value(39000))
				.andExpect(jsonPath("$.voucherCode").value("RAMAT")), "$.code");
			order(member, "PRO_3M", null).andExpect(status().isOk()).andExpect(jsonPath("$.code").value(old));

			AppUser late = existingUser();
			jdbc.update("update pro_voucher set ends_at = null where code = 'RAMAT'");
			jdbc.update("update pro_voucher set active = false where code = 'RAMAT'");
			String pricey = read(order(late, "PRO_3M", null).andExpect(jsonPath("$.amountVnd").value(79000)), "$.code");
			jdbc.update("update pro_voucher set active = true where code = 'RAMAT'");
			String repriced = read(order(late, "PRO_3M", null).andExpect(status().isCreated())
				.andExpect(jsonPath("$.amountVnd").value(39000)), "$.code");
			assertThat(repriced).isNotEqualTo(pricey);
			assertThat(jdbc.queryForObject("select status from payment_order where code = ?", String.class, pricey))
				.isEqualTo("CANCELLED");
		}
		finally {
			jdbc.update("delete from payment_order where voucher_code = 'RAMAT'");
			jdbc.update("delete from pro_voucher where code = 'RAMAT'");
		}
	}

	@Test
	void givenUnusableVouchers_whenOrdering_thenTheMatchingErrorAndNoOrder() throws Exception {
		Instant now = Instant.now().truncatedTo(ChronoUnit.MINUTES);
		String expired = voucher("\"percentOff\":10,\"startsAt\":\"" + now.minusSeconds(172800) + "\",\"endsAt\":\""
				+ now.minusSeconds(86400) + "\"");
		// The admin form sends Vietnam-time offsets, always with seconds (voucher-form.ts). OffsetDateTime.toString drops
		// ":00" seconds, which the API rejects: the test failed whenever it ran at second 0 (main red 13/12).
		String future = voucher("\"percentOff\":10,\"startsAt\":\""
				+ java.time.format.DateTimeFormatter.ISO_OFFSET_DATE_TIME
					.format(now.plusSeconds(86400).atOffset(java.time.ZoneOffset.ofHours(7)))
				+ "\"");
		String yearly = voucher("\"percentOff\":10,\"planCodes\":[\"pro_12m\"]");
		String off = voucher("\"percentOff\":10");
		postJson(admin, "/api/admin/pro/vouchers/" + id(off) + "/deactivate", "").andExpect(status().isOk())
			.andExpect(jsonPath("$.active").value(false));
		AppUser member = existingUser();

		order(member, "PRO_3M", expired).andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("voucher_expired"));
		order(member, "PRO_3M", future).andExpect(status().isNotFound())
			.andExpect(jsonPath("$.error").value("voucher_invalid"));
		order(member, "PRO_3M", off).andExpect(status().isNotFound()).andExpect(jsonPath("$.error").value("voucher_invalid"));
		order(member, "PRO_3M", "NOSUCHCODE" + RANDOM.nextInt(1000)).andExpect(status().isNotFound())
			.andExpect(jsonPath("$.error").value("voucher_invalid"));
		order(member, "PRO_3M", "bad-code!").andExpect(status().isNotFound());
		order(member, "PRO_3M", yearly).andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("voucher_plan"));
		assertThat(jdbc.queryForObject("select count(*) from payment_order where user_id = ?", Long.class, member.id()))
			.isZero();

		getAs(member, "/api/pro/vouchers/" + yearly).andExpect(status().isOk())
			.andExpect(jsonPath("$.plans[0].error").value("voucher_plan"))
			.andExpect(jsonPath("$.plans[0].voucherVnd").doesNotExist())
			.andExpect(jsonPath("$.plans[0].applied").value("none"))
			.andExpect(jsonPath("$.plans[1].finalVnd").value(179000));
		getAs(member, "/api/pro/vouchers/" + expired).andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("voucher_expired"));
		order(member, "PRO_12M", yearly).andExpect(status().isCreated()).andExpect(jsonPath("$.amountVnd").value(179000));
	}

	@Test
	void givenMaxRedemptionsAndPerUserLimit_whenConfirmedOrdersReachThem_thenUsedUp() throws Exception {
		String once = voucher("\"percentOff\":50,\"maxRedemptions\":1");
		String perUser = voucher("\"percentOff\":50");
		AppUser first = existingUser();
		AppUser second = existingUser();
		// An open order does not use the voucher up: only confirmed orders count.
		String a = read(order(first, "PRO_3M", once).andExpect(status().isCreated()), "$.code");
		String b = read(order(second, "PRO_3M", once).andExpect(status().isCreated()), "$.code");
		postJson(admin, "/api/admin/pro/orders/" + a + "/confirm", bankRef(a)).andExpect(status().isOk());

		AppUser third = existingUser();
		order(third, "PRO_3M", once).andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("voucher_used_up"));
		getAs(second, "/api/pro/orders/current").andExpect(jsonPath("$.code").value(b))
			.andExpect(jsonPath("$.amountVnd").value(39000));

		String c = read(order(third, "PRO_3M", perUser).andExpect(status().isCreated()), "$.code");
		postJson(admin, "/api/admin/pro/orders/" + c + "/confirm", bankRef(c)).andExpect(status().isOk());
		order(third, "PRO_12M", perUser).andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("voucher_used_up"));
		order(existingUser(), "PRO_12M", perUser).andExpect(status().isCreated());
	}

	@Test
	void givenVoucherAlreadyAtMaxRedemptions_whenAnotherOpenOrderIsPaid_thenConfirmedButFlaggedOverCap()
			throws Exception {
		String once = voucher("\"percentOff\":50,\"maxRedemptions\":1");
		String a = read(order(existingUser(), "PRO_3M", once).andExpect(status().isCreated()), "$.code");
		String b = read(order(existingUser(), "PRO_3M", once).andExpect(status().isCreated()), "$.code");
		postJson(admin, "/api/admin/pro/orders/" + a + "/confirm", bankRef(a)).andExpect(status().isOk());

		// The member already paid the discounted amount: the order is confirmed, the overrun is flagged for the admin.
		sepay(b, 39000, "FT" + b).andExpect(jsonPath("$.result").value("CONFIRMED"));
		assertThat(overCapFlag(a)).isNull();
		assertThat(overCapFlag(b)).isEqualTo("true");
	}

	private String overCapFlag(String order) {
		return jdbc.queryForObject("select detail->>'voucherOverCap' from audit_log where action = 'pro.order.confirm' "
				+ "and target = ?", String.class, "payment_order:" + order);
	}

	@Test
	void givenBigDiscounts_whenOrdering_thenThePriceNeverDropsBelow1000() throws Exception {
		String amount = voucher("\"amountOffVnd\":500000");
		String percent = voucher("\"percentOff\":90");

		order(existingUser(), "PRO_3M", amount).andExpect(jsonPath("$.amountVnd").value(1000));
		order(existingUser(), "PRO_3M", percent).andExpect(jsonPath("$.amountVnd").value(7000));
		order(existingUser(), "PRO_12M", percent).andExpect(jsonPath("$.amountVnd").value(19000));
	}

	@Test
	void givenPromoAndVoucher_whenOrdering_thenTheLowerPriceWinsAndTheyNeverStack() throws Exception {
		jdbc.update("update pro_promo set active = true");
		String small = voucher("\"percentOff\":10");
		String big = voucher("\"percentOff\":50");
		AppUser member = existingUser();

		getAs(member, "/api/pro/vouchers/" + small).andExpect(jsonPath("$.plans[0].promoVnd").value(49000))
			.andExpect(jsonPath("$.plans[0].voucherVnd").value(71000))
			.andExpect(jsonPath("$.plans[0].finalVnd").value(49000))
			.andExpect(jsonPath("$.plans[0].applied").value("promo"));
		order(member, "PRO_3M", small).andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(49000))
			.andExpect(jsonPath("$.promo").value(true))
			.andExpect(jsonPath("$.voucherCode").doesNotExist())
			.andExpect(jsonPath("$.discount").value("promo"));
		order(member, "PRO_3M", big).andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(39000))
			.andExpect(jsonPath("$.promo").value(false))
			.andExpect(jsonPath("$.voucherCode").value(big))
			.andExpect(jsonPath("$.discount").value("voucher"));
	}

	@Test
	void givenManyVoucherChecks_whenOverTenInTenMinutes_then429_evenWhenTheGuessesWereWrong() throws Exception {
		String code = voucher("\"percentOff\":10");
		AppUser guesser = existingUser();
		for (int i = 0; i < 9; i++) {
			getAs(guesser, "/api/pro/vouchers/GUESS" + i).andExpect(status().isNotFound());
		}
		getAs(guesser, "/api/pro/vouchers/" + code).andExpect(status().isOk());
		getAs(guesser, "/api/pro/vouchers/" + code).andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("rate_limited"));
		getAs(existingUser(), "/api/pro/vouchers/" + code).andExpect(status().isOk());

		jdbc.update("update pro_voucher_check set checked_at = now() - interval '11 minutes' where user_id = ?",
				guesser.id());
		getAs(guesser, "/api/pro/vouchers/" + code).andExpect(status().isOk());
	}

	@Test
	void givenAdminVoucherEndpoints_thenPermissionChecked_validated_andCodesUnique() throws Exception {
		AppUser member = existingUser();
		getAs(member, "/api/admin/pro/vouchers").andExpect(status().isForbidden());
		postJson(member, "/api/admin/pro/vouchers", "{\"code\":\"" + randomCode() + "\",\"percentOff\":10}")
			.andExpect(status().isForbidden());
		postJson(member, "/api/admin/pro/vouchers/1/deactivate", "").andExpect(status().isForbidden());
		mvc.perform(post("/api/pro/orders").contentType(MediaType.APPLICATION_JSON).content("{}"))
			.andExpect(status().is4xxClientError());

		postJson(admin, "/api/admin/pro/vouchers", "{\"code\":\"AB\",\"percentOff\":10}").andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/pro/vouchers", "{\"code\":\"" + randomCode() + "\",\"percentOff\":95}")
			.andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/pro/vouchers", "{\"code\":\"" + randomCode() + "\",\"percentOff\":10,\"amountOffVnd\":5000}")
			.andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/pro/vouchers", "{\"code\":\"" + randomCode() + "\"}").andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/pro/vouchers", "{\"code\":\"" + randomCode() + "\",\"percentOff\":10,\"planCodes\":[\"NOPE\"]}")
			.andExpect(status().isBadRequest());
		String code = voucher("\"percentOff\":15,\"maxRedemptions\":5");
		postJson(admin, "/api/admin/pro/vouchers", "{\"code\":\"" + code.toLowerCase() + "\",\"percentOff\":10}")
			.andExpect(status().isConflict());
		getAs(admin, "/api/admin/pro/vouchers").andExpect(status().isOk())
			.andExpect(jsonPath("$.items[?(@.code == '" + code + "')].percentOff").value(15))
			.andExpect(jsonPath("$.items[?(@.code == '" + code + "')].maxRedemptions").value(5))
			.andExpect(jsonPath("$.items[?(@.code == '" + code + "')].perUserLimit").value(1))
			.andExpect(jsonPath("$.items[?(@.code == '" + code + "')].redemptions").value(0))
			.andExpect(jsonPath("$.items[?(@.code == '" + code + "')].createdBy.id").value((int) admin.id()));
		assertThat(jdbc.queryForObject("select count(*) from audit_log where action = 'pro.voucher.create' and target = ?",
				Long.class, "pro_voucher:" + id(code))).isEqualTo(1);
	}

	private ResultActions order(AppUser user, String plan, String voucher) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\",\"voucher\":" + json(voucher) + "}");
	}

	/** Creates a voucher with a fresh random code through the admin API; returns the code. */
	private String voucher(String fields) throws Exception {
		String code = randomCode();
		postJson(admin, "/api/admin/pro/vouchers", "{\"code\":\"" + code + "\"," + fields + "}")
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.code").value(code))
			.andExpect(jsonPath("$.active").value(true));
		return code;
	}

	private ResultActions sepay(String code, int amount, String ref) throws Exception {
		String body = "{\"id\":" + RANDOM.nextInt(1_000_000_000) + ",\"gateway\":\"MBBank\",\"transferType\":\"in\","
				+ "\"transferAmount\":" + amount + ",\"code\":null,\"content\":\"MBVCB.1 " + code + " X\","
				+ "\"referenceCode\":\"" + ref + "\"}";
		return mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON)
			.content(body)).andExpect(status().isOk());
	}

	private long id(String code) {
		return jdbc.queryForObject("select id from pro_voucher where code = ?", Long.class, code);
	}

	private int redemptions(String code) {
		return jdbc.queryForObject("select count(*) from payment_order where voucher_code = ? and status = 'CONFIRMED'",
				Integer.class, code);
	}

	private static String randomCode() {
		String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
		StringBuilder code = new StringBuilder("T");
		for (int i = 0; i < 11; i++) {
			code.append(alphabet.charAt(RANDOM.nextInt(alphabet.length())));
		}
		return code.toString();
	}

}
