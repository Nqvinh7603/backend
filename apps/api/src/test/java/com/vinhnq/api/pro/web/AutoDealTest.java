package com.vinhnq.api.pro.web;

import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * The price list ({@code GET /api/pro/plans}) names the price checkout gives by itself (NOEL69K, V84 and V89: Pro 3 months at
 * 59.000đ until 27/12/2026 23:59 Vietnam time) with its end, and never a voucher the site does not hand to everyone.
 * Same context as {@link PricingTest} (movable clock).
 */
@Import(PricingTest.ClockConfig.class)
@TestPropertySource(properties = "app.pro.launch-bonus=true")
class AutoDealTest extends ProSupport {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	private static final Instant DURING = LocalDateTime.of(2026, 12, 23, 9, 0).atZone(VN).toInstant();

	private static final Instant AFTER = LocalDateTime.of(2026, 12, 28, 0, 0).atZone(VN).toInstant();

	@Autowired
	PricingTest.MovableClock clock;

	/** V84_1 turns the voucher off for the other tests; on again only while these run. */
	@BeforeEach
	void christmasDeal() {
		jdbc.update("update pro_plan set price_vnd = 109000, active = true where code = 'PRO_3M'");
		jdbc.update("update pro_promo set active = false");
		jdbc.update("update pro_voucher set active = true where code = 'NOEL69K'");
	}

	@AfterEach
	void restore() {
		jdbc.update("update pro_voucher set active = false where code = 'NOEL69K'");
		clock.reset();
		clearCaches();
	}

	@Test
	void givenThePublicDeal_whenAGuestReadsThePrices_thenThePlanHasTheDealPriceAndItsEnd() throws Exception {
		at(DURING);
		plans().andExpect(jsonPath("$.deals", hasSize(1)))
			.andExpect(jsonPath("$.deals[0].planCode").value("PRO_3M"))
			.andExpect(jsonPath("$.deals[0].priceVnd").value(59000))
			.andExpect(jsonPath("$.deals[0].endsAt").value("2026-12-27T16:59:59Z"));
	}

	@Test
	void givenThePublicDeal_whenItEnds_thenItIsGoneEvenFromACachedList() throws Exception {
		at(DURING);
		plans().andExpect(jsonPath("$.deals", hasSize(1)));
		clock.setTo(AFTER);
		plans().andExpect(jsonPath("$.deals", empty()));
	}

	@Test
	void givenAPrivateVoucher_whenAGuestReadsThePrices_thenNothingOfItIsShown() throws Exception {
		String code = ("P" + UUID.randomUUID().toString().replace("-", "")).substring(0, 10).toUpperCase();
		jdbc.update("insert into pro_voucher (code, amount_off_vnd, plan_codes) values (?, 100000, 'PRO_3M')", code);
		at(DURING);
		plans().andExpect(jsonPath("$.deals[0].priceVnd").value(59000)).andExpect(content().string(not(containsString(code))));
		jdbc.update("update pro_voucher set active = false where code = 'NOEL69K'");
		clearCaches();
		plans().andExpect(jsonPath("$.deals", empty()));
	}

	@Test
	void givenAMember_whenOrderingThePlanOnTheList_thenTheyPayTheListedDeal() throws Exception {
		at(DURING);
		AppUser member = existingUser();
		getAs(member, "/api/pro/plans?locale=vi").andExpect(jsonPath("$.deals[0].priceVnd").value(59000));
		postJson(member, "/api/pro/orders", "{\"plan\":\"PRO_3M\"}").andExpect(jsonPath("$.amountVnd").value(59000));
	}

	@Test
	void givenTheMaxDeal_whenAFreeMemberOrdersMaxForAMonth_thenTheyPayTheListedPriceWithoutACode() throws Exception {
		jdbc.update("update pro_plan set price_vnd = 99000, active = true where code = 'MAX_1M'");
		jdbc.update("""
				insert into pro_voucher (code, amount_off_vnd, plan_codes, ends_at, active)
				values ('MAXNOEL49', 50000, 'MAX_1M', timestamptz '2026-12-27 23:59:59+07', true)""");
		try {
			setFlag("pro_max", "EVERYONE");
			at(DURING);
			AppUser member = existingUser();
			getAs(member, "/api/pro/plans?locale=vi")
				.andExpect(jsonPath("$.deals[?(@.planCode == 'MAX_1M')].priceVnd").value(49000))
				.andExpect(jsonPath("$.deals[?(@.planCode == 'PRO_3M')].priceVnd").value(59000));
			postJson(member, "/api/pro/orders", "{\"plan\":\"MAX_1M\"}").andExpect(jsonPath("$.amountVnd").value(49000));
		}
		finally {
			setFlag("pro_max", "STAFF");
			jdbc.update("update payment_order set voucher_code = null where voucher_code = 'MAXNOEL49'");
			jdbc.update("delete from pro_voucher where code = 'MAXNOEL49'");
		}
	}

	/** Checkout fills NOEL69K in by itself; from 14/12 to 23/12/2026 every other plan was refused because of it. */
	@Test
	void givenTheFilledInCode_whenOrderingAPlanItDoesNotCover_thenTheOrderIsMadeAtTheNormalPrice() throws Exception {
		jdbc.update("update pro_plan set price_vnd = 45000, active = true where code = 'PRO_1M'");
		at(DURING);
		AppUser member = existingUser();
		postJson(member, "/api/pro/orders", "{\"plan\":\"PRO_1M\",\"voucher\":\"NOEL69K\"}")
			.andExpect(status().is2xxSuccessful())
			.andExpect(jsonPath("$.amountVnd").value(45000));
	}

	@Test
	void givenAPromoThatIsAlreadyCheaper_whenReadingThePrices_thenTheDealIsNotShown() throws Exception {
		jdbc.update("""
				update pro_promo set plan_code = 'PRO_3M', price_vnd = 49000, cap = 1000000,
				  starts_on = null, ends_on = null, active = true""");
		at(DURING);
		plans().andExpect(jsonPath("$.deals", empty()));
	}

	private void at(Instant instant) {
		clock.setTo(instant);
		clearCaches();
	}

	private ResultActions plans() throws Exception {
		return mvc.perform(get("/api/pro/plans?locale=vi")).andExpect(status().isOk());
	}

}
