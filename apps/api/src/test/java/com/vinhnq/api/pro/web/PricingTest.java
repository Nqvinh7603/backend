package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.domain.LaunchBonus;
import com.vinhnq.api.pro.domain.MemoCode;
import com.vinhnq.api.user.domain.AppUser;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Prices from 13/12/2026 00:00 Vietnam time (V40) switch by the clock, orders keep their price, and the launch-week
 * bonus month is granted once, only for 3-month orders paid before the switch, live or by the catch-up job.
 */
@Import(PricingTest.ClockConfig.class)
@TestPropertySource(properties = "app.pro.launch-bonus=true")
class PricingTest extends ProSupport {

	/** 13/12/2026 00:00 in Vietnam: new prices start, the launch bonus ends. */
	private static final Instant SWITCH = LaunchBonus.UNTIL;

	private static final SecureRandom RANDOM = new SecureRandom();

	@TestConfiguration(proxyBeanMethods = false)
	static class ClockConfig {

		@Bean
		@Primary
		MovableClock movableClock() {
			return new MovableClock();
		}

	}

	/** System time shifted so that "now" is a chosen instant (and keeps ticking from there). */
	static final class MovableClock extends Clock {

		private final AtomicReference<Duration> offset = new AtomicReference<>(Duration.ZERO);

		private final AtomicReference<Instant> stopped = new AtomicReference<>();

		void setTo(Instant at) {
			stopped.set(null);
			offset.set(Duration.between(Instant.now(), at));
		}

		/** Stands still at {@code at}: a test of the last second before a switch must not tick past it. */
		void stopAt(Instant at) {
			stopped.set(at);
		}

		void reset() {
			stopped.set(null);
			offset.set(Duration.ZERO);
		}

		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

		@Override
		public Instant instant() {
			Instant at = stopped.get();
			return at != null ? at : Instant.now().plus(offset.get());
		}

	}

	@Autowired
	MovableClock clock;

	@Autowired
	PaymentService payments;

	/** The plans as V40 leaves them in production (the shared test schema starts without the schedule). */
	@BeforeEach
	void scheduledPrices() {
		jdbc.update("update pro_promo set active = false");
		jdbc.update("""
				update pro_plan set price_vnd = 79000, months = 3, active = true, next_price_vnd = 109000,
				  next_price_from = ? where code = 'PRO_3M'""", Timestamp.from(SWITCH));
		jdbc.update("update pro_plan set price_vnd = 199000, months = 12, active = true where code = 'PRO_12M'");
		jdbc.update("""
				update pro_plan set price_vnd = 499000, active = true, next_price_vnd = 299000, next_price_from = ?
				where code = 'PRO_LIFE'""", Timestamp.from(SWITCH));
		jdbc.update("update pro_plan set price_vnd = 45000, active = true, available_from = ? where code = 'PRO_1M'",
				Timestamp.from(SWITCH));
		jdbc.update("update pro_plan set price_vnd = 19000, active = true, available_from = ? where code = 'PRO_7D'",
				Timestamp.from(SWITCH));
	}

	@AfterEach
	void restore() {
		clock.reset();
		jdbc.update("update pro_plan set next_price_vnd = null, next_price_from = null");
		jdbc.update("update pro_plan set active = false where code in ('PRO_1M', 'PRO_7D')");
		jdbc.update("update pro_plan set available_from = ? where code = 'PRO_7D'", Timestamp.from(SWITCH));
		jdbc.update("update pro_plan set price_vnd = 299000 where code = 'PRO_LIFE'");
		jdbc.update("update pro_promo set active = true");
	}

	// --- the switch --------------------------------------------------------------------------------------------

	@Test
	void givenTheScheduledPrices_whenTheClockCrossesTheSwitch_thenTheListChangesWithoutADeploy() throws Exception {
		clock.setTo(SWITCH.minusSeconds(2));
		clearCaches();
		plans().andExpect(jsonPath("$.plans[?(@.code == 'PRO_1M')]").isEmpty())
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].priceVnd").value(79000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].bonusMonths").value(1))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_12M')].priceVnd").value(199000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_12M')].bonusMonths").value(0))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')].priceVnd").value(499000));
		postJson(existingUser(), "/api/pro/orders", "{\"plan\":\"PRO_1M\"}").andExpect(status().isBadRequest());

		clock.setTo(SWITCH);
		clearCaches();
		plans().andExpect(jsonPath("$.plans[?(@.code == 'PRO_1M')].priceVnd").value(45000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_1M')].months").value(1))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].priceVnd").value(109000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].bonusMonths").value(0))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_12M')].priceVnd").value(199000))
			.andExpect(jsonPath("$.plans[?(@.code == 'PRO_LIFE')].priceVnd").value(299000));
		order(existingUser(), "PRO_1M").andExpect(status().isCreated()).andExpect(jsonPath("$.amountVnd").value(45000));
		order(existingUser(), "PRO_3M").andExpect(status().isCreated()).andExpect(jsonPath("$.amountVnd").value(109000));
		// Admin screen: the price in force, nothing scheduled any more.
		ResultActions admin = getAs(admin(), "/api/admin/pro/plans")
			.andExpect(jsonPath("$[?(@.code == 'PRO_3M')].priceVnd").value(109000));
		assertThat(read(admin, "$[?(@.code == 'PRO_3M')].nextPriceVnd")).isIn("[]", "[null]");
	}

	@Test
	void givenAnAdminEditAfterTheSwitch_whenSaved_thenTheirPriceWinsAndTheScheduleIsFoldedIn() throws Exception {
		clock.setTo(SWITCH.minusSeconds(60));
		AppUser admin = admin();
		putPlan(admin, "PRO_3M", 79000, 3);
		assertThat(jdbc.queryForObject("select next_price_vnd from pro_plan where code = 'PRO_3M'", Integer.class))
			.as("an edit before the switch keeps the schedule").isEqualTo(109000);

		clock.setTo(SWITCH.plus(Duration.ofHours(1)));
		putPlan(admin, "PRO_3M", 99000, 3);
		clearCaches();
		plans().andExpect(jsonPath("$.plans[?(@.code == 'PRO_3M')].priceVnd").value(99000));
		assertThat(jdbc.queryForObject("select next_price_vnd from pro_plan where code = 'PRO_3M'", Integer.class)).isNull();
	}

	// --- Pro 7 ngày (V43) ---------------------------------------------------------------------------------------

	@Test
	void givenPro7Days_whenTheClockCrossesTheSwitch_thenItIsSoldOnlyFromThenAt19k_firstInTheList() throws Exception {
		clock.setTo(SWITCH.minusSeconds(2));
		clearCaches();
		plans().andExpect(jsonPath("$.plans[?(@.code == 'PRO_7D')]").isEmpty());
		order(existingUser(), "PRO_7D").andExpect(status().isBadRequest());

		clock.setTo(SWITCH);
		clearCaches();
		plans().andExpect(jsonPath("$.plans[0].code").value("PRO_7D"))
			.andExpect(jsonPath("$.plans[0].name").value("Pro 7 ngày"))
			.andExpect(jsonPath("$.plans[0].priceVnd").value(19000))
			.andExpect(jsonPath("$.plans[0].days").value(7))
			.andExpect(jsonPath("$.plans[0].months").value(0))
			.andExpect(jsonPath("$.plans[0].bonusMonths").value(0));
		order(existingUser(), "PRO_7D").andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(19000))
			.andExpect(jsonPath("$.days").value(7))
			.andExpect(jsonPath("$.months").value(0));
	}

	@Test
	void givenAPro7DaysOrder_whenConfirmedTwice_thenExactlySevenDaysOnce_andTheMailNamesThePlan() throws Exception {
		AppUser member = existingUser();
		clock.setTo(SWITCH.plus(Duration.ofHours(3)));
		String code = read(order(member, "PRO_7D"), "$.code");
		sepay(code, 19000).andExpect(jsonPath("$.result").value("CONFIRMED"));
		sepay(code, 19000).andExpect(jsonPath("$.result").value("DUPLICATE"));

		assertThat(entitlementCount(member)).isEqualTo(1);
		Timestamp[] period = jdbc.queryForObject("select starts_at, expires_at from entitlement where user_id = ?",
				(rs, n) -> new Timestamp[] { rs.getTimestamp(1), rs.getTimestamp(2) }, member.id());
		assertThat(Duration.between(period[0].toInstant(), period[1].toInstant())).isEqualTo(Duration.ofDays(7));
		assertThat(bonusMonths(code)).isZero();
		assertThat(lastMailTo(member.email()).text()).contains("Pro 7 ngày").doesNotContain("0 tháng");
		getAs(admin(), "/api/admin/pro/orders?q=" + code).andExpect(jsonPath("$.items[0].days").value(7))
			.andExpect(jsonPath("$.items[0].months").value(0));
	}

	@Test
	void givenAnActiveProPeriod_whenAPro7DaysOrderIsConfirmed_thenSevenDaysAreStackedAfterIt() throws Exception {
		AppUser member = existingUser();
		clock.setTo(SWITCH.plus(Duration.ofHours(3)));
		Instant currentEnd = SWITCH.plus(Duration.ofDays(20));
		grant(member, currentEnd);
		String code = read(order(member, "PRO_7D"), "$.code");
		postJson(admin(), "/api/admin/pro/orders/" + code + "/confirm", bankRef(code)).andExpect(status().isOk());

		assertThat(jdbc.queryForObject("select max(expires_at) from entitlement where user_id = ?", Timestamp.class,
				member.id()).toInstant()).isEqualTo(currentEnd.plus(Duration.ofDays(7)));
	}

	@Test
	void givenPro7DaysSoldInLaunchWeek_whenPaidThere_thenNoLaunchBonus() throws Exception {
		jdbc.update("update pro_plan set available_from = null where code = 'PRO_7D'");
		AppUser member = existingUser();
		clock.setTo(Instant.parse("2026-12-10T05:00:00Z"));
		clearCaches();
		plans().andExpect(jsonPath("$.plans[?(@.code == 'PRO_7D')].bonusMonths").value(0));
		String code = read(order(member, "PRO_7D"), "$.code");
		sepay(code, 19000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		assertThat(bonusMonths(code)).isZero();
		assertThat(entitlementCount(member)).isEqualTo(1);
		assertThat(payments.backfillLaunchBonus()).doesNotContain(code);
		assertThat(lastMailTo(member.email()).text()).doesNotContain("tặng thêm");
	}

	@Test
	void givenVouchers_whenPricingPro7Days_thenOnlyOneNamingItApplies() throws Exception {
		clock.setTo(SWITCH.plus(Duration.ofHours(3)));
		AppUser member = existingUser();
		String everyPlan = "ALL" + RANDOM.nextInt(1_000_000);
		String weekly = "WEEK" + RANDOM.nextInt(1_000_000);
		jdbc.update("insert into pro_voucher (code, percent_off) values (?, 20)", everyPlan);
		jdbc.update("insert into pro_voucher (code, percent_off, plan_codes) values (?, 20, 'PRO_7D')", weekly);

		getAs(member, "/api/pro/vouchers/" + everyPlan)
			.andExpect(jsonPath("$.plans[?(@.plan == 'PRO_7D')].error").value("voucher_plan"))
			.andExpect(jsonPath("$.plans[?(@.plan == 'PRO_1M')].finalVnd").value(36000));
		postJson(member, "/api/pro/orders", "{\"plan\":\"PRO_7D\",\"voucher\":\"" + everyPlan + "\"}")
			.andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("voucher_plan"));
		postJson(member, "/api/pro/orders", "{\"plan\":\"PRO_7D\",\"voucher\":\"" + weekly + "\"}")
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(15000));
	}

	// --- orders keep their price -------------------------------------------------------------------------------

	@Test
	void givenAnOrderCreatedBeforeTheSwitch_whenPaidAfterIt_thenItKeepsItsPriceAndTheBankFeedMatchesThatAmount()
			throws Exception {
		AppUser member = existingUser();
		clock.setTo(SWITCH.minus(Duration.ofMinutes(10)));
		String code = read(order(member, "PRO_3M").andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(79000)), "$.code");

		clock.setTo(SWITCH.plus(Duration.ofMinutes(5)));
		order(member, "PRO_3M").andExpect(status().isOk())
			.andExpect(jsonPath("$.code").value(code))
			.andExpect(jsonPath("$.amountVnd").value(79000));
		sepay(code, 109000).andExpect(jsonPath("$.result").value("UNMATCHED"));
		sepay(code, 79000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		assertThat(amount(code)).isEqualTo(79000);
		assertThat(bonusMonths(code)).as("paid after the switch: no launch bonus").isZero();
		assertThat(entitlementCount(member)).isEqualTo(1);
	}

	// --- launch bonus, live ------------------------------------------------------------------------------------

	@Test
	void givenA3MonthOrderPaidInLaunchWeek_whenConfirmedTwice_thenOneBonusMonthAndTheMailSaysSo() throws Exception {
		AppUser member = existingUser();
		clock.setTo(Instant.parse("2026-12-10T05:00:00Z"));
		String code = read(order(member, "PRO_3M"), "$.code");
		Instant before = clock.instant();
		sepay(code, 79000).andExpect(jsonPath("$.result").value("CONFIRMED"));
		Instant after = clock.instant();

		assertThat(bonusMonths(code)).isEqualTo(1);
		assertThat(entitlementCount(member)).isEqualTo(2);
		Instant end = jdbc.queryForObject("select max(expires_at) from entitlement where user_id = ?", Timestamp.class,
				member.id()).toInstant();
		assertThat(end).isBetween(plusMonths(before, 4), plusMonths(after, 4));
		assertThat(lastMailTo(member.email()).text()).contains("tặng thêm 1 tháng Pro");

		sepay(code, 79000).andExpect(jsonPath("$.result").value("DUPLICATE"));
		postJson(admin(), "/api/admin/pro/orders/" + code + "/confirm", bankRef(code))
			.andExpect(status().isOk());
		assertThat(payments.backfillLaunchBonus()).doesNotContain(code);
		assertThat(entitlementCount(member)).as("the bonus is granted once").isEqualTo(2);
	}

	@Test
	void givenOtherPlansOrPaymentsAfterTheWeek_whenConfirmed_thenNoBonus_butAClaimBeforeTheSwitchCounts()
			throws Exception {
		AppUser yearly = existingUser();
		clock.setTo(Instant.parse("2026-12-10T05:00:00Z"));
		String yearlyCode = read(order(yearly, "PRO_12M"), "$.code");
		sepay(yearlyCode, 199000).andExpect(jsonPath("$.result").value("CONFIRMED"));
		assertThat(bonusMonths(yearlyCode)).isZero();

		AppUser late = existingUser();
		clock.setTo(SWITCH.plus(Duration.ofHours(1)));
		String lateCode = read(order(late, "PRO_3M").andExpect(jsonPath("$.amountVnd").value(109000)), "$.code");
		sepay(lateCode, 109000).andExpect(jsonPath("$.result").value("CONFIRMED"));
		assertThat(bonusMonths(lateCode)).isZero();
		assertThat(lastMailTo(late.email()).text()).doesNotContain("tặng thêm");

		// "I've paid" at 23:30 on 12/12, the admin confirms the next morning: paid in the week, so it counts.
		AppUser claimed = existingUser();
		clock.setTo(SWITCH.minus(Duration.ofMinutes(30)));
		String claimedCode = read(order(claimed, "PRO_3M"), "$.code");
		postJson(claimed, "/api/pro/orders/" + claimedCode + "/claim", "{}").andExpect(status().isOk());
		clock.setTo(SWITCH.plus(Duration.ofHours(8)));
		postJson(admin(), "/api/admin/pro/orders/" + claimedCode + "/confirm", bankRef(claimedCode))
			.andExpect(status().isOk());
		assertThat(bonusMonths(claimedCode)).isEqualTo(1);
	}

	// --- launch bonus, catch-up of orders confirmed before this shipped ---------------------------------------

	@Test
	void givenOrdersConfirmedBeforeTheFeature_whenTheCatchUpRunsTwice_thenOnlyLaunchWeek3MonthOrdersGetOneMonth_once()
			throws Exception {
		clock.setTo(Instant.parse("2026-12-14T03:00:00Z"));
		AppUser early = existingUser();
		String inWeek = confirmedOrder(early, "PRO_3M", null, Instant.parse("2026-12-06T02:00:00Z"), 0);
		AppUser beforeLaunch = existingUser();
		String tooEarly = confirmedOrder(beforeLaunch, "PRO_3M", null, Instant.parse("2026-12-04T10:00:00Z"), 0);
		AppUser yearly = existingUser();
		String otherPlan = confirmedOrder(yearly, "PRO_12M", null, Instant.parse("2026-12-07T02:00:00Z"), 0);
		AppUser done = existingUser();
		String alreadyGiven = confirmedOrder(done, "PRO_3M", null, Instant.parse("2026-12-07T02:00:00Z"), 1);
		AppUser lastMinute = existingUser();
		String claimedInWeek = confirmedOrder(lastMinute, "PRO_3M", SWITCH.minus(Duration.ofHours(1)),
				SWITCH.plus(Duration.ofHours(2)), 0);

		List<String> first = payments.backfillLaunchBonus();
		assertThat(first).contains(inWeek, claimedInWeek).doesNotContain(tooEarly, otherPlan, alreadyGiven);
		assertThat(payments.backfillLaunchBonus()).as("second run").isEmpty();

		assertThat(bonusMonths(inWeek)).isEqualTo(1);
		assertThat(bonusMonths(tooEarly)).isZero();
		assertThat(entitlementCount(early)).isEqualTo(2);
		assertThat(entitlementCount(beforeLaunch)).isEqualTo(1);
		assertThat(entitlementCount(done)).isEqualTo(1);
		// The bonus month is stacked after the paid three months.
		Instant paidEnd = plusMonths(Instant.parse("2026-12-06T02:00:00Z"), 3);
		assertThat(jdbc.queryForObject("select max(expires_at) from entitlement where user_id = ?", Timestamp.class,
				early.id()).toInstant()).isEqualTo(plusMonths(paidEnd, 1));
		assertThat(auditRows("pro.order.launch_bonus", "payment_order:" + inWeek)).isEqualTo(1);
		deliverMail();
		assertThat(mailbox.sentTo(early.email())).as("no mail for old orders").isEmpty();
	}

	// --- helpers -----------------------------------------------------------------------------------------------

	/** An order confirmed the way it was before the bonus existed: a PAYMENT entitlement of its months, no bonus. */
	private String confirmedOrder(AppUser user, String plan, Instant claimedAt, Instant confirmedAt, int bonus) {
		String code = MemoCode.generate(RANDOM);
		int months = "PRO_12M".equals(plan) ? 12 : 3;
		Long id = jdbc.queryForObject("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, promo, status,
				  created_at, expires_at, claimed_at, confirmed_at, bonus_months)
				values (?, ?, ?, 39000, 79000, ?, false, 'CONFIRMED', ?, ?, ?, ?, ?) returning id""", Long.class, code,
				user.id(), plan, months, Timestamp.from(confirmedAt.minusSeconds(600)),
				Timestamp.from(confirmedAt.plus(Duration.ofDays(1))), claimedAt == null ? null : Timestamp.from(claimedAt),
				Timestamp.from(confirmedAt), bonus);
		jdbc.update("""
				insert into entitlement (user_id, source, starts_at, expires_at, note, order_id)
				values (?, 'PAYMENT', ?, ?, 'order', ?)""", user.id(), Timestamp.from(confirmedAt),
				Timestamp.from(plusMonths(confirmedAt, months)), id);
		return code;
	}

	private ResultActions plans() throws Exception {
		return mvc.perform(get("/api/pro/plans?locale=vi")).andExpect(status().isOk());
	}

	private ResultActions order(AppUser user, String plan) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\"}");
	}

	private void putPlan(AppUser admin, String code, int price, int months) throws Exception {
		mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/admin/pro/plans/" + code)
			.with(signedInAs(admin))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameVi\":\"Pro 3 tháng\",\"nameEn\":\"Pro 3 months\",\"priceVnd\":" + price + ",\"months\":"
					+ months + ",\"active\":true}"))
			.andExpect(status().isOk());
	}

	private ResultActions sepay(String code, int amount) throws Exception {
		String body = "{\"id\":" + RANDOM.nextInt(1_000_000_000) + ",\"gateway\":\"MBBank\",\"transferType\":\"in\","
				+ "\"transferAmount\":" + amount + ",\"code\":null,\"content\":\"MBVCB.1 " + code + " X\","
				+ "\"referenceCode\":\"FT" + RANDOM.nextInt(1_000_000_000) + "\"}";
		return mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON)
			.content(body)).andExpect(status().isOk());
	}

	private int amount(String code) {
		return jdbc.queryForObject("select amount_vnd from payment_order where code = ?", Integer.class, code);
	}

	private int bonusMonths(String code) {
		return jdbc.queryForObject("select bonus_months from payment_order where code = ?", Integer.class, code);
	}

	private int entitlementCount(AppUser user) {
		return jdbc.queryForObject("select count(*) from entitlement where user_id = ? and revoked_at is null",
				Integer.class, user.id());
	}

	private static Instant plusMonths(Instant at, int months) {
		return at.atOffset(ZoneOffset.UTC).plusMonths(months).toInstant();
	}

}
