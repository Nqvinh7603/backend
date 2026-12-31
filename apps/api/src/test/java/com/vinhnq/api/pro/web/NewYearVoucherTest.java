package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * NAMMOI2027 (V105): 20% off PRO_3M and the three Max plans, applied by itself from 01/01/2027 00:00 to 10/01/2027
 * 23:59:59 Vietnam time. Given the 2027 list prices, when the clock is in the window, then those four plans cost less in
 * the list, in the quote and in the order; outside it, or for another plan, nothing changes. Same context as
 * {@link PricingTest} (movable clock).
 */
@Import(PricingTest.ClockConfig.class)
@TestPropertySource(properties = "app.pro.launch-bonus=true")
class NewYearVoucherTest extends ProSupport {

	private static final String CODE = "NAMMOI2027";

	/** 01/01/2027 00:00 in Vietnam. */
	private static final Instant START = Instant.parse("2026-12-31T17:00:00Z");

	/** 10/01/2027 23:59:59 in Vietnam. */
	private static final Instant END = Instant.parse("2027-01-10T16:59:59Z");

	private static final Map<String, Integer> LIST = Map.of("PRO_7D", 19000, "PRO_1M", 69000, "PRO_3M", 149000, "PRO_12M",
			349000, "MAX_1M", 149000, "MAX_3M", 349000, "MAX_12M", 899000);

	/** 20% off, rounded down to whole thousands like every percentage voucher. */
	private static final Map<String, Integer> DISCOUNTED = Map.of("PRO_3M", 119000, "MAX_1M", 119000, "MAX_3M", 279000,
			"MAX_12M", 719000);

	@Autowired
	PricingTest.MovableClock clock;

	private List<Map<String, Object>> plansBefore;

	private String maxAudience;

	/** V105_1 turns the voucher off for the other tests; on again, with the dates V105 gave it, only while these run. */
	@BeforeEach
	void pricesOf2027() {
		plansBefore = jdbc.queryForList("select code, price_vnd, active, available_from from pro_plan");
		maxAudience = jdbc.queryForObject("select audience from feature_flag where key = 'pro_max'", String.class);
		setFlag("pro_max", "EVERYONE");
		jdbc.update("update pro_promo set active = false");
		LIST.forEach((code, price) -> jdbc
			.update("update pro_plan set price_vnd = ?, active = true, available_from = null where code = ?", price, code));
		jdbc.update("update pro_voucher set active = true where code = ?", CODE);
	}

	@AfterEach
	void restore() {
		clock.reset();
		jdbc.update("update pro_voucher set active = false where code = ?", CODE);
		plansBefore.forEach(plan -> jdbc.update(
				"update pro_plan set price_vnd = ?, active = ?, available_from = ? where code = ?", plan.get("price_vnd"),
				plan.get("active"), plan.get("available_from"), plan.get("code")));
		jdbc.update("update pro_promo set active = true");
		setFlag("pro_max", maxAudience);
		clearCaches();
	}

	@Test
	void givenTheWindow_whenAGuestReadsThePrices_thenExactlyTheFourPlansAreCheaperUntilItsEnd() throws Exception {
		for (Instant at : List.of(START, END.minusSeconds(1))) {
			at(at);
			ResultActions list = plans().andExpect(jsonPath("$.deals", hasSize(DISCOUNTED.size())));
			for (Map.Entry<String, Integer> plan : DISCOUNTED.entrySet()) {
				String deal = "$.deals[?(@.planCode == '" + plan.getKey() + "')].";
				list.andExpect(jsonPath(deal + "priceVnd").value(plan.getValue()))
					.andExpect(jsonPath(deal + "endsAt").value(END.toString()));
			}
		}
	}

	@Test
	void givenTheWindow_whenOrderingWithoutACode_thenTheFourPlansCostLessAndTheOthersTheirListPrice() throws Exception {
		at(START);
		for (Map.Entry<String, Integer> plan : LIST.entrySet()) {
			Integer discounted = DISCOUNTED.get(plan.getKey());
			order(existingUser(), plan.getKey(), null).andExpect(status().is2xxSuccessful())
				.andExpect(jsonPath("$.regularPriceVnd").value(plan.getValue()))
				.andExpect(jsonPath("$.amountVnd").value(discounted == null ? plan.getValue() : discounted))
				.andExpect(jsonPath("$.voucherCode").value(discounted == null ? nullValue() : org.hamcrest.Matchers.is(CODE)));
		}
	}

	/** Checkout fills the code in by itself, so a plan it does not cover must still get its order. */
	@Test
	void givenTheFilledInCode_whenQuotingAndOrdering_thenEachPlanGetsItsOwnPriceAndNoneIsRefused() throws Exception {
		at(START);
		ResultActions quote = getAs(existingUser(), "/api/pro/vouchers/" + CODE + "?locale=vi").andExpect(status().isOk());
		for (Map.Entry<String, Integer> plan : LIST.entrySet()) {
			int price = DISCOUNTED.getOrDefault(plan.getKey(), plan.getValue());
			quote.andExpect(jsonPath("$.plans[?(@.plan == '" + plan.getKey() + "')].finalVnd").value(price));
			order(existingUser(), plan.getKey(), CODE).andExpect(status().is2xxSuccessful())
				.andExpect(jsonPath("$.amountVnd").value(price));
		}
	}

	@Test
	void givenOutsideTheWindow_whenReadingAndOrdering_thenListPrices() throws Exception {
		for (Instant at : List.of(START.minusSeconds(1), END)) {
			at(at);
			plans().andExpect(jsonPath("$.deals", empty()));
			for (String plan : DISCOUNTED.keySet()) {
				order(existingUser(), plan, null).andExpect(jsonPath("$.amountVnd").value(LIST.get(plan)));
			}
		}
	}

	/** Notebooks, the combo and the course are not named, so the code can never touch them. */
	@Test
	void givenTheMigration_thenTheCodeNamesOnlyTheApprovedPlans_oncePerMember() {
		assertThat(jdbc.queryForMap("select percent_off, plan_codes, per_user_limit, max_redemptions from pro_voucher where code = ?",
				CODE))
			.containsEntry("percent_off", 20)
			.containsEntry("plan_codes", "PRO_3M,MAX_1M,MAX_3M,MAX_12M")
			.containsEntry("per_user_limit", 1)
			.containsEntry("max_redemptions", null);
	}

	private void at(Instant instant) {
		clock.stopAt(instant);
		clearCaches();
	}

	private ResultActions plans() throws Exception {
		return mvc.perform(get("/api/pro/plans?locale=vi")).andExpect(status().isOk());
	}

	private ResultActions order(AppUser user, String plan, String voucher) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":" + json(plan) + ",\"voucher\":" + json(voucher) + "}");
	}

}
