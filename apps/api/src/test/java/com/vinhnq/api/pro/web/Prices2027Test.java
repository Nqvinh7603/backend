package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.aiinterview.application.OttoSiteFacts;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Prices from 01/01/2027 00:00 Vietnam time (V91), switched by the server clock. Given the schedule, when the clock
 * stands at the last second of 2026, then plans cost what they did and say what comes; one second later the new prices
 * apply and lifetime is not sold, while an order opened before keeps its price until it expires. Same context as
 * {@link PricingTest} (movable clock).
 */
@Import(PricingTest.ClockConfig.class)
@TestPropertySource(properties = "app.pro.launch-bonus=true")
class Prices2027Test extends ProSupport {

	/** 01/01/2027 00:00 in Vietnam. */
	private static final Instant SWITCH = Instant.parse("2026-12-31T17:00:00Z");

	private static final Instant LAST_SECOND = SWITCH.minusSeconds(1);

	private static final Map<String, Integer> PRICES_2027 = Map.of("PRO_7D", 19000, "PRO_1M", 69000, "PRO_3M", 149000,
			"PRO_12M", 349000, "MAX_1M", 149000, "MAX_3M", 349000, "MAX_12M", 899000);

	@Autowired
	PricingTest.MovableClock clock;

	@Autowired
	OttoSiteFacts otto;

	private List<Map<String, Object>> plansBefore;

	private String maxAudience;

	/** The plans as V91 leaves them in production (the shared test schema starts without the schedule). */
	@BeforeEach
	void scheduledPrices() {
		plansBefore = jdbc.queryForList("select * from pro_plan");
		maxAudience = jdbc.queryForObject("select audience from feature_flag where key = 'pro_max'", String.class);
		setFlag("pro_max", "EVERYONE");
		jdbc.update("update pro_promo set active = false");
		plan("PRO_7D", 19000, 0, null);
		plan("PRO_1M", 45000, 1, 69000);
		plan("PRO_3M", 109000, 3, 149000);
		plan("PRO_12M", 199000, 12, 349000);
		plan("PRO_LIFE", 299000, 36, null);
		plan("MAX_1M", 99000, 1, 149000);
		plan("MAX_3M", 249000, 3, 349000);
		plan("MAX_12M", 699000, 12, 899000);
		jdbc.update("update pro_plan set available_until = ? where code = 'PRO_LIFE'", Timestamp.from(SWITCH));
		clearCaches();
	}

	@AfterEach
	void restore() {
		clock.reset();
		for (Map<String, Object> plan : plansBefore) {
			jdbc.update("""
					update pro_plan set price_vnd = ?, months = ?, active = ?, available_from = ?, next_price_vnd = ?,
					  next_price_from = ?, available_until = ?, name_vi = ?, name_en = ? where code = ?""",
					plan.get("price_vnd"), plan.get("months"), plan.get("active"), plan.get("available_from"),
					plan.get("next_price_vnd"), plan.get("next_price_from"), plan.get("available_until"),
					plan.get("name_vi"), plan.get("name_en"), plan.get("code"));
		}
		setFlag("pro_max", maxAudience);
		jdbc.update("update pro_promo set active = true");
		clearCaches();
	}

	private void plan(String code, int price, int months, Integer price2027) {
		jdbc.update("""
				update pro_plan set price_vnd = ?, months = ?, active = true, available_from = null, next_price_vnd = ?,
				  next_price_from = ?, available_until = null where code = ?""", price, months, price2027,
				price2027 == null ? null : Timestamp.from(SWITCH), code);
	}

	// --- the list ------------------------------------------------------------------------------------------------

	@Test
	void givenTheLastSecondOf2026_whenItPasses_thenTheListSwitchesThatSecond_thoughItIsCached() throws Exception {
		clock.stopAt(LAST_SECOND);
		plans().andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].priceVnd").value(109000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].nextPriceVnd").value(149000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].nextPriceFrom").value(SWITCH.toString()))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].availableUntil").value(contains(nullValue())))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')].priceVnd").value(299000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')].nextPriceVnd").value(contains(nullValue())))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')].availableUntil").value(SWITCH.toString()))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_7D')].nextPriceVnd").value(contains(nullValue())));

		// No cache is cleared here: the list is up to a minute old and still changes on the second.
		clock.stopAt(SWITCH);
		ResultActions after = plans();
		after.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')]").isEmpty());
		for (Map.Entry<String, Integer> plan : PRICES_2027.entrySet()) {
			String one = "$.plans[?(@.code == '" + plan.getKey() + "')].";
			after.andExpect(jsonPath(one + "priceVnd").value(plan.getValue()))
				.andExpect(jsonPath(one + "nextPriceVnd").value(contains(nullValue())))
				.andExpect(jsonPath(one + "nextPriceFrom").value(contains(nullValue())));
		}
	}

	// --- orders --------------------------------------------------------------------------------------------------

	@Test
	void givenTheLastSecondOf2026_whenOrdering_thenTodaysPrices_andOneSecondLaterTheNewOnes() throws Exception {
		clock.stopAt(LAST_SECOND);
		order(existingUser(), "PRO_3M").andExpect(status().isCreated()).andExpect(jsonPath("$.amountVnd").value(109000));
		order(existingUser(), "PRO_LIFE").andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(299000));

		clock.stopAt(SWITCH);
		for (Map.Entry<String, Integer> plan : PRICES_2027.entrySet()) {
			order(existingUser(), plan.getKey()).andExpect(status().isCreated())
				.andExpect(jsonPath("$.amountVnd").value(plan.getValue()))
				.andExpect(jsonPath("$.regularPriceVnd").value(plan.getValue()));
		}
		order(existingUser(), "PRO_LIFE").andExpect(status().isBadRequest());
	}

	@Test
	void givenAnOrderOpenedBefore2027_whenComingBackAfter_thenItKeepsItsPriceUntilItExpires() throws Exception {
		clock.stopAt(LAST_SECOND);
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");

		clock.stopAt(SWITCH.plus(Duration.ofHours(8)));
		order(member, "PRO_3M").andExpect(status().isOk())
			.andExpect(jsonPath("$.code").value(code))
			.andExpect(jsonPath("$.amountVnd").value(109000));
		// 10% off the new price is 134.000đ: a code must not make the member pay more than the order they have.
		order(member, "PRO_3M", voucher(10)).andExpect(status().isOk())
			.andExpect(jsonPath("$.code").value(code))
			.andExpect(jsonPath("$.amountVnd").value(109000));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.order.code").value(code))
			.andExpect(jsonPath("$.order.amountVnd").value(109000));

		sepay(code, 109000).andExpect(jsonPath("$.result").value("CONFIRMED"));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.tier").value("PRO"));
	}

	@Test
	void givenAnOrderOpenedBefore2027_whenACodeIsCheaperStill_thenTheLowerPriceWins() throws Exception {
		clock.stopAt(LAST_SECOND);
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");

		clock.stopAt(SWITCH);
		String half = voucher(50);
		assertThat(read(order(member, "PRO_3M", half).andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(74000))
			.andExpect(jsonPath("$.voucherCode").value(half)), "$.code")).isNotEqualTo(code);
	}

	@Test
	void givenAnOrderOpenedBefore2027_whenItExpired_thenTheNextOneHasTheNewPrice() throws Exception {
		clock.stopAt(LAST_SECOND);
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");

		clock.stopAt(LAST_SECOND.plus(Duration.ofHours(24)));
		assertThat(read(order(member, "PRO_3M").andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(149000)), "$.code")).isNotEqualTo(code);
	}

	@Test
	void givenALifetimeOrderOpenedBefore2027_whenPaidAfter_thenLifetimeStarts_andCanStillNotBeOrdered() throws Exception {
		clock.stopAt(LAST_SECOND);
		AppUser member = existingUser();
		String code = read(order(member, "PRO_LIFE"), "$.code");

		clock.stopAt(SWITCH.plus(Duration.ofHours(8)));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.order.code").value(code))
			.andExpect(jsonPath("$.order.amountVnd").value(299000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')]").isEmpty());
		sepay(code, 299000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		getAs(member, "/api/pro/status").andExpect(jsonPath("$.lifetime").value(true));
		order(existingUser(), "PRO_LIFE").andExpect(status().isBadRequest());
	}

	// --- discounts -----------------------------------------------------------------------------------------------

	@Test
	void givenAPaidWeek_whenUpgrading_thenItsPriceComesOffTheRegularPriceOfTheMoment() throws Exception {
		clock.stopAt(SWITCH.minus(Duration.ofDays(2)));
		AppUser member = existingUser();
		sepay(read(order(member, "PRO_7D"), "$.code"), 19000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		clock.stopAt(LAST_SECOND);
		// The member's own price keeps the announcement next to it.
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].promo.priceVnd").value(90000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].nextPriceVnd").value(149000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].nextPriceFrom").value(SWITCH.toString()))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')].availableUntil").value(SWITCH.toString()));

		clock.stopAt(SWITCH);
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].promo.priceVnd").value(130000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].weekCreditVnd").value(19000));
		order(member, "PRO_3M").andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(130000))
			.andExpect(jsonPath("$.creditVnd").value(19000));
	}

	@Test
	void givenAnOrderAtADealPrice_whenTheDealEndsWithTheYear_thenAWeekCreditDoesNotReplaceItWithADearerOne()
			throws Exception {
		clock.stopAt(SWITCH.minus(Duration.ofDays(2)));
		AppUser member = existingUser();
		sepay(read(order(member, "PRO_7D"), "$.code"), 19000).andExpect(jsonPath("$.result").value("CONFIRMED"));
		jdbc.update("""
				update pro_promo set plan_code = 'PRO_12M', price_vnd = 149000, cap = 1000000,
				  starts_on = date '2026-12-28', ends_on = date '2026-12-31', active = true""");
		clock.stopAt(LAST_SECOND);
		String code = read(order(member, "PRO_12M").andExpect(jsonPath("$.amountVnd").value(149000)), "$.code");

		clock.stopAt(SWITCH);
		// With the credit a new order would cost 349.000 − 19.000 = 330.000đ.
		order(member, "PRO_12M").andExpect(status().isOk())
			.andExpect(jsonPath("$.code").value(code))
			.andExpect(jsonPath("$.amountVnd").value(149000));
	}

	@Test
	void givenAPercentageVoucher_whenOrdering_thenItIsTakenOffTheRegularPriceOfTheMoment() throws Exception {
		String fifth = voucher(20);
		clock.stopAt(LAST_SECOND);
		order(existingUser(), "PRO_3M", fifth).andExpect(jsonPath("$.amountVnd").value(87000));
		clock.stopAt(SWITCH);
		order(existingUser(), "PRO_3M", fifth).andExpect(jsonPath("$.amountVnd").value(119000))
			.andExpect(jsonPath("$.regularPriceVnd").value(149000));
	}

	// --- admin ---------------------------------------------------------------------------------------------------

	@Test
	void givenAScheduledPrice_whenAnAdminSavesThePlan_thenTheScheduleAndTheEndOfSaleStay() throws Exception {
		clock.stopAt(LAST_SECOND);
		save("PRO_3M", 99000, 3).andExpect(jsonPath("$.nextPriceVnd").value(149000))
			.andExpect(jsonPath("$.nextPriceFrom").value(SWITCH.toString()));
		save("PRO_LIFE", 299000, 36).andExpect(jsonPath("$.availableUntil").value(SWITCH.toString()));
		getAs(admin(), "/api/admin/pro/plans")
			.andExpect(jsonPath("$[?(@.code == 'PRO_LIFE')].availableUntil").value(SWITCH.toString()));
		plans().andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].priceVnd").value(99000));

		clock.stopAt(SWITCH);
		plans().andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].priceVnd").value(149000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')]").isEmpty());

		// Saving after the change keeps the price on sale and leaves nothing scheduled.
		save("PRO_3M", 139000, 3).andExpect(jsonPath("$.nextPriceVnd").doesNotExist());
		plans().andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].priceVnd").value(139000));
	}

	// --- Otto ----------------------------------------------------------------------------------------------------

	@Test
	void givenTheSchedule_whenOttoIsAsked_thenItKnowsTheNewPricesAndTheEndOfLifetime() {
		clock.stopAt(LAST_SECOND);
		assertThat(otto.text("vi")).contains("109.000đ").contains("từ 01/01/2027 giá 149.000đ")
			.contains("ngừng bán từ 01/01/2027, ai đã mua vẫn dùng tiếp");
		assertThat(otto.text("en")).contains("not sold any more from 01/01/2027, members who have it keep it");

		clock.stopAt(SWITCH);
		clearCaches();
		assertThat(otto.text("vi")).contains("149.000đ").doesNotContain("109.000đ", "299.000đ")
			.contains("đã ngừng bán từ 01/01/2027; ai đã mua vẫn dùng tiếp");
		assertThat(otto.text("en")).contains("not sold any more since 01/01/2027; members who have it keep it");
	}

	@Test
	void givenTheCourseIsOnSale_whenOttoIsAsked_thenItKnowsWhichPlansIncludeIt() {
		String before = jdbc.queryForObject("select audience from feature_flag where key = 'course'", String.class);
		try {
			setFlag("course", "EVERYONE");
			jdbc.update("insert into course_chapter (course, number, title, free, published, body) values "
					+ "('ewallet', 1, 'Placeholder', true, true, 'placeholder')");
			clearCaches();
			assertThat(otto.text("vi")).contains("/courses/ewallet/", "Không nằm trong gói Pro nào",
					"Mọi gói Pro Max (1, 3 và 12 tháng) đã gồm khoá này");
			assertThat(otto.text("en")).contains("/en/courses/ewallet/", "Not part of any Pro plan")
				.doesNotContain("/courses/enterprise/");
		}
		finally {
			setFlag("course", before);
			jdbc.update("delete from course_chapter where course = 'ewallet'");
		}
	}

	// --- helpers -------------------------------------------------------------------------------------------------

	private ResultActions plans() throws Exception {
		return mvc.perform(get("/api/pro/plans?locale=vi")).andExpect(status().isOk());
	}

	private ResultActions order(AppUser user, String plan) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\"}");
	}

	private ResultActions order(AppUser user, String plan, String voucher) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\",\"voucher\":\"" + voucher + "\"}");
	}

	private String voucher(int percent) {
		String code = ("NY" + UUID.randomUUID().toString().replace("-", "").substring(0, 8)).toUpperCase();
		jdbc.update("insert into pro_voucher (code, percent_off) values (?, ?)", code, percent);
		return code;
	}

	private ResultActions save(String code, int price, int months) throws Exception {
		return mvc.perform(put("/api/admin/pro/plans/" + code).with(signedInAs(admin()))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameVi\":\"Tên mới\",\"nameEn\":\"New name\",\"priceVnd\":" + price + ",\"months\":" + months
					+ ",\"active\":true}"))
			.andExpect(status().isOk());
	}

	private ResultActions sepay(String code, int amount) throws Exception {
		int id = ThreadLocalRandom.current().nextInt(1_000_000_000);
		String body = "{\"id\":" + id + ",\"gateway\":\"MBBank\",\"transferType\":\"in\",\"transferAmount\":" + amount
				+ ",\"code\":null,\"content\":\"MBVCB.1 " + code + " X\",\"referenceCode\":\"FT" + code + "\"}";
		return mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON)
			.content(body)).andExpect(status().isOk());
	}

}
