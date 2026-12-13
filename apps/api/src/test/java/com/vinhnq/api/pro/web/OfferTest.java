package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.domain.LaunchOffer;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** The Pro offer card on Today: which offer runs (banner voucher, else the promo) and who sees the card. */
class OfferTest extends ProSupport {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	private String code;

	@BeforeEach
	void launchVoucherInTheBanner() {
		jdbc.update("update pro_promo set active = false, plan_code = 'PRO_3M', price_vnd = 49000, cap = 100, ends_on = null, starts_on = null");
		jdbc.update("update pro_plan set price_vnd = 79000, months = 3, active = true where code = 'PRO_3M'");
		jdbc.update("delete from site_banner");
		code = ("R" + UUID.randomUUID().toString().replace("-", "")).substring(0, 10).toUpperCase();
		// Ends at 00:00 Vietnam time five days from now: today counts, so 5 days are left.
		Instant ends = LocalDate.now(VN).plusDays(5).atStartOfDay(VN).toInstant();
		jdbc.update("insert into pro_voucher (code, percent_off, plan_codes, ends_at, max_redemptions) "
				+ "values (?, 50, 'PRO_3M', ?, 100)", code, Timestamp.from(ends));
		jdbc.update("insert into site_banner (text_vi, text_en, link, active) values ('Ưu đãi', 'Offer', ?, true)",
				"/me/pro/?voucher=" + code);
	}

	@AfterEach
	void restore() {
		jdbc.update("delete from site_banner");
		jdbc.update("update pro_promo set active = true");
	}

	@Test
	void givenTrialUserWithoutPro_whenOfferActive_thenCardWithCodePriceAndDaysLeft() throws Exception {
		AppUser member = triedTrial();

		getAs(member, "/api/pro/offer").andExpect(status().isOk())
			.andExpect(jsonPath("$.key").value("voucher:" + code))
			.andExpect(jsonPath("$.code").value(code))
			.andExpect(jsonPath("$.planCode").value("PRO_3M"))
			.andExpect(jsonPath("$.months").value(3))
			.andExpect(jsonPath("$.priceVnd").value(39000))
			.andExpect(jsonPath("$.regularVnd").value(79000))
			.andExpect(jsonPath("$.daysLeft").value(5))
			.andExpect(jsonPath("$.card").value(true));
	}

	@Test
	void givenMemberWhoHitAProLock_whenOfferActive_thenCard() throws Exception {
		AppUser member = existingUser();
		jdbc.update("insert into funnel_event (day, event, detail, subject, user_id) values (current_date, 'upsell_shown', "
				+ "'question', ?, ?)", "u:" + member.id(), member.id());

		getAs(member, "/api/pro/offer").andExpect(jsonPath("$.card").value(true));
	}

	@Test
	void givenMemberWhoNeverTriedPro_whenOfferActive_thenOfferWithoutCard() throws Exception {
		getAs(existingUser(), "/api/pro/offer").andExpect(status().isOk())
			.andExpect(jsonPath("$.code").value(code))
			.andExpect(jsonPath("$.card").value(false));
	}

	@Test
	void givenProMember_whenAskingForTheOffer_thenNothing() throws Exception {
		AppUser pro = proUser();
		jdbc.update("insert into pro_trial_use (user_id, day, kind, item) values (?, current_date, 'ANSWER', 'a/b')",
				pro.id());

		getAs(pro, "/api/pro/offer").andExpect(status().isNoContent());
	}

	@Test
	void givenExpiredVoucherAndNoPromo_whenAskingForTheOffer_thenNothing() throws Exception {
		jdbc.update("update pro_voucher set ends_at = now() - interval '1 minute' where code = ?", code);

		getAs(triedTrial(), "/api/pro/offer").andExpect(status().isNoContent());
	}

	@Test
	void givenNoBannerVoucher_whenThePromoApplies_thenThePromoWithItsLastDay() throws Exception {
		jdbc.update("delete from site_banner");
		LocalDate lastDay = LocalDate.now(VN).plusDays(2);
		jdbc.update("update pro_promo set active = true, price_vnd = 39000, ends_on = ?", java.sql.Date.valueOf(lastDay));

		getAs(triedTrial(), "/api/pro/offer").andExpect(status().isOk())
			.andExpect(jsonPath("$.key").value("promo:PRO_3M:" + lastDay))
			.andExpect(jsonPath("$.code").doesNotExist())
			.andExpect(jsonPath("$.priceVnd").value(39000))
			.andExpect(jsonPath("$.daysLeft").value(3));
	}

	@Test
	void givenCardDismissed_whenAskingAgain_thenHiddenForThatOfferOnly() throws Exception {
		AppUser member = triedTrial();

		postJson(member, "/api/pro/offer/dismiss", "{\"key\":\"voucher:" + code + "\"}").andExpect(status().isNoContent());
		postJson(member, "/api/pro/offer/dismiss", "{\"key\":\"voucher:" + code + "\"}").andExpect(status().isNoContent());
		getAs(member, "/api/pro/offer").andExpect(jsonPath("$.card").value(false))
			.andExpect(jsonPath("$.daysLeft").value(5)); // the lock panel still shows the days left

		// A new offer has a new key, so the card shows again.
		jdbc.update("update site_banner set link = '/me/pro/'");
		jdbc.update("update pro_promo set active = true, price_vnd = 39000, ends_on = null, starts_on = null");
		clearCaches(); // the banner read is cached; the admin editor evicts it, a raw update does not
		getAs(member, "/api/pro/offer").andExpect(jsonPath("$.key").value("promo:PRO_3M:open"))
			.andExpect(jsonPath("$.daysLeft").doesNotExist())
			.andExpect(jsonPath("$.card").value(true));

		postJson(member, "/api/pro/offer/dismiss", "{\"key\":\"<script>\"}").andExpect(status().isBadRequest());
	}

	@Test
	void givenAnEndInstant_whenCountingDaysLeft_thenTodayCountsAndTheEndIsExclusive() {
		ZonedDateTime morning = LocalDate.of(2026, 12, 7).atTime(10, 0).atZone(VN);
		Instant endOf12th = LocalDate.of(2026, 12, 13).atStartOfDay(VN).toInstant();
		assertThat(LaunchOffer.daysLeft(endOf12th, morning.toInstant(), VN)).isEqualTo(6);
		assertThat(LaunchOffer.daysLeft(endOf12th, endOf12th.minusSeconds(60), VN)).isEqualTo(1);
		assertThat(LaunchOffer.daysLeft(null, morning.toInstant(), VN)).isNull();
	}

	private AppUser triedTrial() {
		AppUser member = existingUser();
		jdbc.update("insert into pro_trial_use (user_id, day, kind, item) values (?, current_date, 'ANSWER', 'a/b')",
				member.id());
		return member;
	}

}
