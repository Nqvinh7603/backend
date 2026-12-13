package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.domain.VietQrPayload;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** VietQR orders: create, claim, admin confirm (PAYMENT entitlement), promo, expiry, webhook. */
class ProPaymentsTest extends ProSupport {

	@Autowired
	PaymentService payments;

	/** The promo is global; these tests start with it off unless they turn it on. */
	@BeforeEach
	void promoOff() {
		jdbc.update("update pro_promo set active = false, plan_code = 'PRO_3M', price_vnd = 49000, cap = 100, ends_on = null, starts_on = null");
		jdbc.update("update pro_plan set price_vnd = 79000, months = 3, active = true where code = 'PRO_3M'");
		jdbc.update("update pro_plan set price_vnd = 199000, months = 12, active = true where code = 'PRO_12M'");
	}

	@AfterEach
	void promoDefault() {
		jdbc.update("update pro_promo set active = true");
	}

	private ResultActions order(AppUser user, String plan) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\"}");
	}

	/**
	 * Given a guest on a Pro paywall, when the public price list is read,
	 * then it carries prices, the promo and the free member's daily Pro trial (so the paywall quotes the real numbers),
	 * and nothing about the caller.
	 */
	@Test
	void givenGuest_whenReadingPlans_thenPricesAndPromoWithoutSession_andNothingPersonal() throws Exception {
		mvc.perform(get("/api/pro/plans").param("locale", "vi"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.plans[0].code").value("PRO_3M"))
			.andExpect(jsonPath("$.plans[0].priceVnd").value(79000))
			.andExpect(jsonPath("$.plans[0].promo").doesNotExist())
			.andExpect(jsonPath("$.plans[1].months").value(12))
			.andExpect(jsonPath("$.paymentsEnabled").isBoolean())
			.andExpect(jsonPath("$.trial.answersPerDay").value(3))
			.andExpect(jsonPath("$.trial.postsPerDay").value(3))
			.andExpect(jsonPath("$.trial.codePerDay").value(3))
			.andExpect(jsonPath("$.trial.mocksPerDay").value(1))
			.andExpect(jsonPath("$.tier").doesNotExist())
			.andExpect(jsonPath("$.order").doesNotExist());
		// Straight in the DB (no admin edit): the cached list keeps the old prices until it is evicted or expires.
		jdbc.update("update pro_promo set active = true");
		mvc.perform(get("/api/pro/plans")).andExpect(jsonPath("$.plans[0].promo").doesNotExist());
		clearCaches();
		mvc.perform(get("/api/pro/plans")).andExpect(jsonPath("$.plans[0].promo.priceVnd").value(49000));
	}

	@Test
	void givenMember_whenOrdering_thenDynamicQrWithAmountAndMemo_andSamePlanReturnsTheSameOrder() throws Exception {
		AppUser member = existingUser();
		ResultActions created = order(member, "PRO_3M").andExpect(status().isCreated())
			.andExpect(jsonPath("$.status").value("PENDING"))
			.andExpect(jsonPath("$.amountVnd").value(79000))
			.andExpect(jsonPath("$.regularPriceVnd").value(79000))
			.andExpect(jsonPath("$.promo").value(false))
			.andExpect(jsonPath("$.accountName").value("NGUYEN QUANG VINH"));
		String code = read(created, "$.code");
		assertThat(code).matches("SR[2-9A-HJKMNP-Z]{5}");
		Map<String, String> tags = VietQrPayload.parse(read(created, "$.qrPayload"));
		assertThat(tags.get("54")).isEqualTo("79000");
		assertThat(VietQrPayload.tlv(tags.get("62")).get("08")).isEqualTo(code);
		Instant expires = Instant.parse(read(created, "$.expiresAt"));
		assertThat(expires).isBetween(Instant.now().plus(Duration.ofHours(23)), Instant.now().plus(Duration.ofHours(25)));

		order(member, "PRO_3M").andExpect(status().isOk()).andExpect(jsonPath("$.code").value(code));
		getAs(member, "/api/pro/orders/current").andExpect(jsonPath("$.code").value(code));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.paymentsEnabled").value(true))
			.andExpect(jsonPath("$.order.code").value(code))
			.andExpect(jsonPath("$.plans[0].code").value("PRO_3M"))
			.andExpect(jsonPath("$.plans[1].priceVnd").value(199000));

		String other = read(order(member, "PRO_12M").andExpect(status().isCreated()).andExpect(jsonPath("$.amountVnd").value(199000)), "$.code");
		assertThat(other).isNotEqualTo(code);
		assertThat(jdbc.queryForObject("select status from payment_order where code = ?", String.class, code)).isEqualTo("CANCELLED");

		order(member, "NOPE").andExpect(status().isBadRequest());
		// Admins may create a test order to preview checkout.
		order(existingUser(SystemRole.ADMIN), "PRO_3M").andExpect(status().isCreated());
	}

	/**
	 * Given a member on the one-screen checkout (an order is created as soon as a plan is picked),
	 * when they switch plans and back,
	 * then the first plan's order opens again with the same memo code (HTTP 200, not a new order);
	 * and an order they cancelled themselves, or one past its validity, is never reopened.
	 */
	@Test
	void givenPlanSwitchedAndBack_thenTheSameCodeIsReused_butNotAfterCancelOrExpiry() throws Exception {
		AppUser member = existingUser();
		String quarterly = read(order(member, "PRO_3M").andExpect(status().isCreated()), "$.code");
		String yearly = read(order(member, "PRO_12M").andExpect(status().isCreated()), "$.code");
		order(member, "PRO_3M").andExpect(status().isOk()).andExpect(jsonPath("$.code").value(quarterly))
			.andExpect(jsonPath("$.status").value("PENDING")).andExpect(jsonPath("$.qrPayload").isString());
		assertThat(jdbc.queryForObject("select status from payment_order where code = ?", String.class, yearly)).isEqualTo("CANCELLED");
		order(member, "PRO_12M").andExpect(status().isOk()).andExpect(jsonPath("$.code").value(yearly));
		assertThat(jdbc.queryForObject("select count(*) from payment_order where user_id = ?", Integer.class, member.id())).isEqualTo(2);

		// yearly is cancelled by the member (never reopened); quarterly (replaced) is made stale (never reopened).
		postJson(member, "/api/pro/orders/" + yearly + "/cancel", "").andExpect(status().isOk());
		jdbc.update("update payment_order set expires_at = now() - interval '1 minute' where code = ?", quarterly);
		String fresh = read(order(member, "PRO_3M").andExpect(status().isCreated()), "$.code");
		assertThat(fresh).isNotIn(quarterly, yearly);
		String fresh12 = read(order(member, "PRO_12M").andExpect(status().isCreated()), "$.code");
		assertThat(fresh12).isNotEqualTo(yearly);
	}

	@Test
	void givenClaimedOrder_whenAdminConfirmsTwice_thenOnePaymentEntitlement_userMailed_andRenewalExtends() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		int adminMails = mailbox.sentTo("contact@steelreed.com").size();
		postJson(member, "/api/pro/orders/" + code + "/claim", "").andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("PAID_CLAIMED"));
		postJson(member, "/api/pro/orders/" + code + "/claim", "").andExpect(status().isOk());
		deliverMail();
		assertThat(mailbox.sentTo("contact@steelreed.com")).hasSize(adminMails + 1);
		postJson(existingUser(), "/api/pro/orders/" + code + "/claim", "").andExpect(status().isNotFound());
		order(member, "PRO_12M").andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("order_open"));
		postJson(member, "/api/pro/orders/" + code + "/cancel", "").andExpect(status().isConflict());

		AppUser admin = admin();
		getAs(admin, "/api/admin/pro/orders?status=PAID_CLAIMED&q=" + code).andExpect(jsonPath("$.items[0].code").value(code))
			.andExpect(jsonPath("$.items[0].user.email").value(member.email()));
		postJson(admin, "/api/admin/pro/orders/" + code + "/confirm", bankRef(code)).andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("CONFIRMED"));
		postJson(admin, "/api/admin/pro/orders/" + code + "/confirm", bankRef(code)).andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("CONFIRMED"));
		assertThat(jdbc.queryForObject("select count(*) from entitlement where user_id = ? and source = 'PAYMENT'",
				Integer.class, member.id())).isEqualTo(1);
		assertThat(auditRows("pro.order.confirm", "payment_order:" + code)).isEqualTo(1);
		assertThat(lastMailTo(member.email()).subject()).contains("Pro 3");
		Instant firstEnd = Instant.parse(read(getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO")), "$.proExpiresAt"));
		assertThat(firstEnd).isBetween(Instant.now().plus(Duration.ofDays(88)), Instant.now().plus(Duration.ofDays(93)));

		String renewal = read(order(member, "PRO_12M").andExpect(status().isCreated()), "$.code");
		postJson(admin, "/api/admin/pro/orders/" + renewal + "/confirm", bankRef(renewal)).andExpect(status().isOk());
		Instant secondEnd = Instant.parse(read(getAs(member, "/api/me"), "$.proExpiresAt"));
		assertThat(secondEnd).isBetween(firstEnd.plus(Duration.ofDays(364)), firstEnd.plus(Duration.ofDays(367)));
	}

	/**
	 * Given a claimed order SePay has not matched (no provider_ref),
	 * when an admin confirms it without a bank reference (no body, blank, too short),
	 * then 400 and nothing is granted;
	 * when they confirm it with the bank reference they read off the statement,
	 * then it is CONFIRMED, provider_ref is "manual:<ref>" and the audit detail carries it;
	 * and the same reference on another order is refused (409).
	 */
	@Test
	void givenClaimedOrder_whenAdminConfirmsWithoutBankRef_then400_andWithBankRefConfirmedWithManualRefAndAudit()
			throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		postJson(member, "/api/pro/orders/" + code + "/claim", "").andExpect(status().isOk());
		deliverMail(); // the claim mail to the owner goes out here, not inside another test's mail count
		AppUser admin = admin();
		String url = "/api/admin/pro/orders/" + code + "/confirm";
		postJson(admin, url, "").andExpect(status().isBadRequest());
		postJson(admin, url, "{}").andExpect(status().isBadRequest());
		postJson(admin, url, "{\"bankRef\":\"   \"}").andExpect(status().isBadRequest());
		postJson(admin, url, "{\"bankRef\":\"ab\"}").andExpect(status().isBadRequest());
		postJson(admin, url, "{\"bankRef\":\"  ab  \"}").andExpect(status().isBadRequest());
		postJson(admin, url, "{\"bankRef\":\"" + "x".repeat(101) + "\"}").andExpect(status().isBadRequest());
		assertThat(jdbc.queryForObject("select status from payment_order where code = ?", String.class, code))
			.isEqualTo("PAID_CLAIMED");
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("MEMBER"));

		String ref = "FT26342" + code;
		postJson(admin, url, "{\"bankRef\":\" " + ref + " \"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("CONFIRMED"))
			.andExpect(jsonPath("$.providerRef").value("manual:" + ref));
		assertThat(jdbc.queryForObject("select provider_ref from payment_order where code = ?", String.class, code))
			.isEqualTo("manual:" + ref);
		assertThat(jdbc.queryForObject("select detail->>'providerRef' from audit_log where action = 'pro.order.confirm' and target = ?",
				String.class, "payment_order:" + code)).isEqualTo("manual:" + ref);
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO")).andExpect(jsonPath("$.proSource").value("PAYMENT"));

		String other = read(order(existingUser(), "PRO_3M"), "$.code");
		postJson(admin, "/api/admin/pro/orders/" + other + "/confirm", "{\"bankRef\":\"" + ref + "\"}")
			.andExpect(status().isConflict());
		assertThat(jdbc.queryForObject("select status from payment_order where code = ?", String.class, other))
			.isEqualTo("PENDING");
	}

	@Test
	void givenOpenOrders_whenCancelledOrExpired_thenClosedAndNoQr() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		postJson(member, "/api/pro/orders/" + code + "/cancel", "").andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("CANCELLED"))
			.andExpect(jsonPath("$.qrPayload").doesNotExist());
		getAs(member, "/api/pro/orders/current").andExpect(status().isNotFound());

		String second = read(order(member, "PRO_3M"), "$.code");
		jdbc.update("update payment_order set expires_at = now() - interval '1 minute' where code = ?", second);
		assertThat(payments.expireDue()).isGreaterThanOrEqualTo(1);
		assertThat(jdbc.queryForObject("select status from payment_order where code = ?", String.class, second)).isEqualTo("EXPIRED");
		postJson(member, "/api/pro/orders/" + second + "/claim", "").andExpect(status().isConflict());

		AppUser admin = admin();
		String third = read(order(member, "PRO_3M"), "$.code");
		postJson(admin, "/api/admin/pro/orders/" + third + "/cancel", "{\"reason\":\"\"}").andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/pro/orders/" + third + "/cancel", "{\"reason\":\"duplicate\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("CANCELLED"));
		postJson(admin, "/api/admin/pro/orders/" + third + "/confirm", bankRef(third)).andExpect(status().isConflict());
		assertThat(auditRows("pro.order.cancel", "payment_order:" + third)).isEqualTo(1);
	}

	@Test
	void givenPromoWithCapOne_thenFirstOrderGetsPromo_untilOneIsConfirmed_andExistingOrderKeepsItsPrice() throws Exception {
		AppUser admin = admin();
		mvc.perform(put("/api/admin/pro/promo").with(signedInAs(admin)).with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"planCode\":\"PRO_3M\",\"priceVnd\":49000,\"cap\":"
					+ (confirmedPromos() + 1) + ",\"endsAt\":null,\"active\":true}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.remaining").value(1));
		assertThat(auditRows("pro.promo.update", "pro_promo:1")).isGreaterThanOrEqualTo(1);

		AppUser first = existingUser();
		AppUser second = existingUser();
		getAs(first, "/api/pro/status").andExpect(jsonPath("$.plans[0].promo.priceVnd").value(49000))
			.andExpect(jsonPath("$.plans[1].promo").doesNotExist());
		String a = read(order(first, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(49000)).andExpect(jsonPath("$.promo").value(true)), "$.code");
		String b = read(order(second, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(49000)), "$.code");
		postJson(admin, "/api/admin/pro/orders/" + a + "/confirm", bankRef(a)).andExpect(status().isOk());

		AppUser third = existingUser();
		order(third, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(79000)).andExpect(jsonPath("$.promo").value(false));
		getAs(third, "/api/pro/status").andExpect(jsonPath("$.plans[0].promo").doesNotExist());
		getAs(second, "/api/pro/orders/current").andExpect(jsonPath("$.code").value(b)).andExpect(jsonPath("$.amountVnd").value(49000));
		getAs(admin, "/api/admin/pro/promo").andExpect(jsonPath("$.remaining").value(0));
	}

	@Test
	void givenAdmin_whenEditingPlans_thenNewOrdersUseTheNewPrice_andValidated() throws Exception {
		AppUser admin = admin();
		// The list starts with PRO_1M (V40, sort 0); it is inactive in the test schema.
		getAs(admin, "/api/admin/pro/plans").andExpect(jsonPath("$[?(@.code == 'PRO_3M')].nameVi").value("Pro 3 tháng"));
		mvc.perform(get("/api/pro/plans")).andExpect(jsonPath("$.plans[0].priceVnd").value(79000)); // cached now
		String body = "{\"nameVi\":\"Pro 3 tháng\",\"nameEn\":\"Pro 3 months\",\"priceVnd\":%d,\"months\":3,\"active\":true}";
		mvc.perform(put("/api/admin/pro/plans/PRO_3M").with(signedInAs(admin)).with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content(body.formatted(500))).andExpect(status().isBadRequest());
		mvc.perform(put("/api/admin/pro/plans/PRO_3M").with(signedInAs(admin)).with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content(body.formatted(89000))).andExpect(status().isOk()).andExpect(jsonPath("$.priceVnd").value(89000));
		order(existingUser(), "PRO_3M").andExpect(jsonPath("$.amountVnd").value(89000));
		// The admin edit evicted the public price list: guests see the new price at once, not after the TTL.
		mvc.perform(get("/api/pro/plans")).andExpect(jsonPath("$.plans[0].priceVnd").value(89000));
		assertThat(auditRows("pro.plan.update", "pro_plan:PRO_3M")).isGreaterThanOrEqualTo(1);
	}

	@Test
	void givenWebhook_whenUnsignedOrWrong_then401_andSignedMatchConfirmsOnce() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		String body = "{\"memo\":\"CT " + code + " FT2611\",\"amountVnd\":79000,\"providerRef\":\"tx-" + code + "\"}";
		mvc.perform(post("/api/payments/webhook").contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isUnauthorized());
		mvc.perform(post("/api/payments/webhook").header("X-Signature", "00").contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isUnauthorized());
		// Another transfer (its own provider id: a feed never reuses one), short by 78 000: parked, not granted.
		String wrongAmount = body.replace("79000", "1000").replace("tx-", "tx-short-");
		mvc.perform(post("/api/payments/webhook").header("X-Signature", sign(wrongAmount)).contentType(MediaType.APPLICATION_JSON).content(wrongAmount))
			.andExpect(status().isOk()).andExpect(jsonPath("$.result").value("UNMATCHED"));
		mvc.perform(post("/api/payments/webhook").header("X-Signature", sign(body)).contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isOk()).andExpect(jsonPath("$.result").value("CONFIRMED"));
		mvc.perform(post("/api/payments/webhook").header("X-Signature", sign(body)).contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isOk()).andExpect(jsonPath("$.result").value("DUPLICATE"));
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO")).andExpect(jsonPath("$.proSource").value("PAYMENT"));
		// The bank feed needs no admin bank reference: provider_ref is its own transaction id, never "manual:".
		assertThat(jdbc.queryForObject("select provider_ref from payment_order where code = ?", String.class, code))
			.isEqualTo("tx-" + code);
	}

	@Test
	void givenSepay_whenKeyWrong_then401_andIncomingMatchConfirmsOnce() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		String body = "{\"id\":92704,\"gateway\":\"MBBank\",\"transferType\":\"in\",\"transferAmount\":79000,"
				+ "\"code\":null,\"content\":\"MBVCB.123 " + code + " FT2611\",\"referenceCode\":\"FT2611\"}";
		mvc.perform(post("/api/payments/sepay").contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isUnauthorized());
		mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey wrong").contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isUnauthorized());
		String outgoing = body.replace("\"in\"", "\"out\"").replace("92704", "92705");
		mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key").contentType(MediaType.APPLICATION_JSON).content(outgoing))
			.andExpect(status().isOk()).andExpect(jsonPath("$.result").value("IGNORED"));
		mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key").contentType(MediaType.APPLICATION_JSON).content("{\"gateway\":\"MBBank\"}"))
			.andExpect(status().isOk()).andExpect(jsonPath("$.result").value("IGNORED"));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.autoConfirm").value(true));
		mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key").contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true)).andExpect(jsonPath("$.result").value("CONFIRMED"));
		mvc.perform(post("/api/payments/sepay").header("Authorization", "apikey test-sepay-key").contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isOk()).andExpect(jsonPath("$.result").value("DUPLICATE"));
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO")).andExpect(jsonPath("$.proSource").value("PAYMENT"));
	}

	@Test
	void givenSepayWithoutValidKey_whenBodyIsNotJson_then401BeforeAnyParsing_andValidKeyGets400() throws Exception {
		mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey wrong").contentType(MediaType.APPLICATION_JSON).content("{not json"))
			.andExpect(status().isUnauthorized());
		mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key").contentType(MediaType.APPLICATION_JSON).content("{not json"))
			.andExpect(status().isBadRequest());
	}

	private int confirmedPromos() {
		return jdbc.queryForObject("select count(*) from payment_order where promo and status = 'CONFIRMED' and plan_code = 'PRO_3M'", Integer.class);
	}

	private static String sign(String body) throws Exception {
		Mac mac = Mac.getInstance("HmacSHA256");
		mac.init(new SecretKeySpec("test-webhook-secret".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
		return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
	}

}
