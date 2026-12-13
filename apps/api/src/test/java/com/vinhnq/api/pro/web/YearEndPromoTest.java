package com.vinhnq.api.pro.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * The year-end deal (V76): Pro 12 months at 149.000đ from 28/12/2026 00:00 to 31/12/2026 23:59 Vietnam time, priced
 * by the server when the order is created; never stacked with a voucher (the lower price wins). Same context as
 * {@link PricingTest} (movable clock).
 */
@Import(PricingTest.ClockConfig.class)
@TestPropertySource(properties = "app.pro.launch-bonus=true")
class YearEndPromoTest extends ProSupport {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	private static final Instant START = LocalDateTime.of(2026, 12, 28, 0, 0).atZone(VN).toInstant();

	private static final Instant END = LocalDateTime.of(2027, 1, 1, 0, 0).atZone(VN).toInstant();

	@Autowired
	PricingTest.MovableClock clock;

	/** The promo row as V76 seeds it (other tests rewrite the single row). */
	@BeforeEach
	void yearEndDeal() {
		jdbc.update("update pro_plan set price_vnd = 199000, months = 12, active = true where code = 'PRO_12M'");
		jdbc.update("""
				update pro_promo set plan_code = 'PRO_12M', price_vnd = 149000, cap = 1000000,
				  starts_on = date '2026-12-28', ends_on = date '2026-12-31', active = true""");
	}

	@AfterEach
	void restore() {
		clock.reset();
		clearCaches();
	}

	@Test
	void givenTheDeal_whenBeforeTheFirstDay_thenRegularPriceAndNoPromo() throws Exception {
		at(START.minusSeconds(1));
		plans().andExpect(jsonPath("$.plans[?(@.code == 'PRO_12M')].promo").value(org.hamcrest.Matchers.contains(
				org.hamcrest.Matchers.nullValue())));
		order(existingUser(), "PRO_12M").andExpect(jsonPath("$.amountVnd").value(199000))
			.andExpect(jsonPath("$.promo").value(false));
	}

	@Test
	void givenTheDeal_whenItRuns_thenTheServerPrices149kWithACountdownEnd() throws Exception {
		at(START);
		plans().andExpect(jsonPath("$.plans[?(@.code == 'PRO_12M')].promo.priceVnd").value(149000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_12M')].promo.startsOn").value("2026-12-28"))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_12M')].promo.endsAt").value("2026-12-31"))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_12M')].promo.until").value("2026-12-31T17:00:00Z"))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_12M')].promo.limited").value(false))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].promo").value(org.hamcrest.Matchers.contains(
					org.hamcrest.Matchers.nullValue())));
		AppUser member = existingUser();
		getAs(member, "/api/pro/status").andExpect(
				jsonPath("$.plans[?(@.code == 'PRO_12M')].promo.priceVnd").value(149000));
		order(member, "PRO_12M").andExpect(jsonPath("$.amountVnd").value(149000))
			.andExpect(jsonPath("$.regularPriceVnd").value(199000))
			.andExpect(jsonPath("$.promo").value(true));
		order(existingUser(), "PRO_3M").andExpect(jsonPath("$.promo").value(false));
	}

	@Test
	void givenTheDeal_whenTheLastSecondPasses_thenRegularPriceAgain() throws Exception {
		at(END.minusSeconds(1));
		order(existingUser(), "PRO_12M").andExpect(jsonPath("$.amountVnd").value(149000));
		at(END);
		order(existingUser(), "PRO_12M").andExpect(jsonPath("$.amountVnd").value(199000))
			.andExpect(jsonPath("$.promo").value(false));
	}

	@Test
	void givenTheDealAndAVoucher_whenOrdering_thenTheLowerPriceWinsWithoutStacking() throws Exception {
		at(START.plusSeconds(3600));
		String small = voucher(10);
		String big = voucher(50);
		// 10% off 199k = 179k > 149k: the deal wins and the voucher is not used up.
		order(existingUser(), "PRO_12M", small).andExpect(jsonPath("$.amountVnd").value(149000))
			.andExpect(jsonPath("$.promo").value(true))
			.andExpect(jsonPath("$.voucherCode").doesNotExist());
		// 50% off 199k = 99k < 149k: the voucher wins, the deal does not come off on top.
		order(existingUser(), "PRO_12M", big).andExpect(jsonPath("$.amountVnd").value(99000))
			.andExpect(jsonPath("$.promo").value(false))
			.andExpect(jsonPath("$.voucherCode").value(big));
	}

	@Test
	void givenAdmin_whenSettingAStartDate_thenItIsStoredAndValidated() throws Exception {
		AppUser admin = admin();
		putPromo(admin, "{\"planCode\":\"PRO_12M\",\"priceVnd\":149000,\"cap\":1000000,\"startsOn\":\"2026-12-28\","
				+ "\"endsAt\":\"2026-12-31\",\"active\":true}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.startsOn").value("2026-12-28"))
			.andExpect(jsonPath("$.endsAt").value("2026-12-31"));
		putPromo(admin, "{\"planCode\":\"PRO_12M\",\"priceVnd\":149000,\"cap\":1000000,\"startsOn\":\"2027-01-02\","
				+ "\"endsAt\":\"2026-12-31\",\"active\":true}")
			.andExpect(status().isBadRequest());
		// No start date: applies at once, as before startsOn existed.
		at(START.minusSeconds(86_400 * 3));
		putPromo(admin, "{\"planCode\":\"PRO_12M\",\"priceVnd\":149000,\"cap\":1000000,\"endsAt\":\"2026-12-31\","
				+ "\"active\":true}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.startsOn").doesNotExist());
		order(existingUser(), "PRO_12M").andExpect(jsonPath("$.amountVnd").value(149000));
	}

	private void at(Instant instant) {
		clock.setTo(instant);
		clearCaches();
	}

	private String voucher(int percent) {
		String code = ("Y" + UUID.randomUUID().toString().replace("-", "")).substring(0, 10).toUpperCase();
		jdbc.update("insert into pro_voucher (code, percent_off, plan_codes, max_redemptions) values (?, ?, 'PRO_12M', 100)",
				code, percent);
		return code;
	}

	private ResultActions plans() throws Exception {
		return mvc.perform(get("/api/pro/plans?locale=vi")).andExpect(status().isOk());
	}

	private ResultActions order(AppUser user, String plan) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\"}");
	}

	private ResultActions order(AppUser user, String plan, String voucher) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\",\"voucher\":\"" + voucher + "\"}");
	}

	private ResultActions putPromo(AppUser admin, String json) throws Exception {
		return mvc.perform(put("/api/admin/pro/promo").with(signedInAs(admin)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

}
