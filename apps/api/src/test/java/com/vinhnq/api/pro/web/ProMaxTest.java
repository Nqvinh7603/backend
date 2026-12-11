package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.application.Entitlements;
import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.Feature;
import com.vinhnq.api.pro.domain.FeatureAccess;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Pro Max · Thực chiến (owner decision 09/12/2026). Principle: paid or gifted Pro time is never lost; Max runs on top
 * of Pro, and while Max is active the remaining Pro time is frozen and resumes when Max ends. Every policy case is one
 * Given / When / Then test, paid through the SePay webhook like a real transfer.
 */
@Import(ProMaxTest.ClockConfig.class)
class ProMaxTest extends ProSupport {

	@TestConfiguration(proxyBeanMethods = false)
	static class ClockConfig {

		@Bean
		@Primary
		MovableClock maxClock() {
			return new MovableClock();
		}

	}

	/** System time shifted by an offset (keeps ticking). */
	static final class MovableClock extends Clock {

		private final AtomicReference<Duration> offset = new AtomicReference<>(Duration.ZERO);

		void advance(Duration by) {
			offset.set(offset.get().plus(by));
		}

		void reset() {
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
			return Instant.now().plus(offset.get());
		}

	}

	@Autowired
	MovableClock clock;

	@Autowired
	Entitlements features;

	@BeforeEach
	void maxLaunched() {
		jdbc.update("update pro_promo set active = false");
		jdbc.update("update pro_plan set active = true where code like 'MAX_%'");
		jdbc.update("update pro_plan set price_vnd = 79000, months = 3, active = true where code = 'PRO_3M'");
		setLaunched(true);
	}

	@AfterEach
	void restore() {
		clock.reset();
		setLaunched(false);
		jdbc.update("update pro_max_launch set launched_at = null");
		jdbc.update("update pro_voucher set active = false, starts_at = null, ends_at = null where code = 'MAXLAUNCH'");
		jdbc.update("update pro_promo set active = true");
	}

	private void setLaunched(boolean on) {
		setFlag("pro_max", on ? "EVERYONE" : "STAFF");
	}

	// --- helpers ---------------------------------------------------------------------------------------------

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

	/** Orders {@code plan} and pays it over the bank feed. */
	private void buy(AppUser user, String plan) throws Exception {
		ResultActions created = order(user, plan);
		sepay(read(created, "$.code"), Integer.parseInt(read(created, "$.amountVnd")))
			.andExpect(jsonPath("$.result").value("CONFIRMED"));
	}

	private AccessTimeline timeline(AppUser user) {
		return entitlements.timeline(user.id());
	}

	/** Live rows of one tier, soonest first: [starts_at, expires_at]. */
	private List<Map<String, Object>> rows(AppUser user, String plan) {
		return jdbc.queryForList("""
				select starts_at, expires_at, source from entitlement
				where user_id = ? and plan = ? and revoked_at is null order by starts_at, id""", user.id(), plan);
	}

	private static Instant at(Object timestamp) {
		return timestamp == null ? null : ((Timestamp) timestamp).toInstant();
	}

	private static Instant plusMonths(Instant start, int months) {
		return start.atOffset(ZoneOffset.UTC).plusMonths(months).toInstant();
	}

	private AppUser proForDays(int days) {
		AppUser user = existingUser();
		grant(user, Instant.now().plus(Duration.ofDays(days)));
		return user;
	}

	// --- 1. Free → Max ---------------------------------------------------------------------------------------

	@Test
	void givenFreeMember_whenBuysMax1Month_thenMax30DaysThenFree() throws Exception {
		AppUser member = existingUser();

		buy(member, "MAX_1M");

		Map<String, Object> max = rows(member, "MAX").getFirst();
		assertThat(at(max.get("expires_at"))).isEqualTo(plusMonths(at(max.get("starts_at")), 1));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.tier").value("PRO"))
			.andExpect(jsonPath("$.max.until").isNotEmpty())
			.andExpect(jsonPath("$.max.proAfter").value(false));

		clock.advance(Duration.ofDays(32));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.tier").value("MEMBER"))
			.andExpect(jsonPath("$.max").doesNotExist());
	}

	// --- 2. Pro 50 days → Max: Pro frozen, resumes -------------------------------------------------------------

	@Test
	void givenPro50DaysLeft_whenBuysMax1Month_thenMaxNow_proFrozen_thenPro50DaysAfterMax() throws Exception {
		AppUser member = proForDays(50);
		Instant proEnd = at(rows(member, "PRO").getFirst().get("expires_at"));

		buy(member, "MAX_1M");

		Map<String, Object> max = rows(member, "MAX").getFirst();
		Instant maxStart = at(max.get("starts_at"));
		Instant maxEnd = at(max.get("expires_at"));
		assertThat(maxEnd).isEqualTo(plusMonths(maxStart, 1));
		Instant shifted = at(rows(member, "PRO").getFirst().get("expires_at"));
		assertThat(shifted).isEqualTo(proEnd.plus(Duration.between(maxStart, maxEnd)));
		AccessTimeline t = timeline(member);
		assertThat(t.max()).isTrue();
		assertThat(t.frozenProDays()).isEqualTo(50);
		assertThat(t.proAfterMaxUntil()).isEqualTo(shifted);
		assertThat(jdbc.queryForObject("select count(*) from entitlement_shift s join entitlement e on e.id = s.entitlement_id where e.user_id = ?",
				Integer.class, member.id())).isEqualTo(1);
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.max.proDays").value(50))
			.andExpect(jsonPath("$.entitlement.expiresAt").value(shifted.toString()));

		clock.advance(Duration.ofDays(32));
		AccessTimeline after = timeline(member);
		assertThat(after.max()).isFalse();
		assertThat(after.active()).isTrue();
		assertThat(after.accessUntil()).isEqualTo(shifted);
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.tier").value("PRO"))
			.andExpect(jsonPath("$.max").doesNotExist());
	}

	@Test
	void givenPro50DaysLeft_whenMaxPaid_thenMailSaysProKeptAndResumeDate() throws Exception {
		AppUser member = proForDays(50);
		buy(member, "MAX_1M");
		awaitEvents();
		var mail = lastMailTo(member.email());
		assertThat(mail.subject()).contains("Max 1 tháng");
		assertThat(mail.html()).contains("Pro còn 50 ngày của bạn được giữ, chạy tiếp từ")
			.contains("không tự gia hạn");
	}

	// --- 3. Lifetime Pro → Max 3 months, 20% off --------------------------------------------------------------

	@Test
	void givenLifetimePro_whenBuysMax3Months_then20PercentOff_max90Days_thenLifetimeContinues() throws Exception {
		AppUser member = existingUser();
		grant(member, null);
		getAs(member, "/api/pro/status")
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].maxDiscount.kind").value("lifetime"))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].maxDiscount.priceVnd").value(199000))
			.andExpect(jsonPath("$.plans[?(@.code == 'MAX_3M')].keep.lifetime").value(true));

		ResultActions created = order(member, "MAX_3M").andExpect(jsonPath("$.amountVnd").value(199000))
			.andExpect(jsonPath("$.discount").value("lifetime"))
			.andExpect(jsonPath("$.tier").value("MAX"));
		sepay(read(created, "$.code"), 199000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		Map<String, Object> max = rows(member, "MAX").getFirst();
		assertThat(at(max.get("expires_at"))).isEqualTo(plusMonths(at(max.get("starts_at")), 3));
		assertThat(rows(member, "PRO")).hasSize(1).first().satisfies(r -> assertThat(r.get("expires_at")).isNull());
		assertThat(timeline(member).proAfterMaxLifetime()).isTrue();

		clock.advance(Duration.ofDays(95));
		AccessTimeline after = timeline(member);
		assertThat(after.max()).isFalse();
		assertThat(after.lifetime()).isTrue();
	}

	@Test
	void givenLifetimePro_whenLaunchOfferRuns_thenTheBetterDiscountWins_neverStacked() throws Exception {
		AppUser member = existingUser();
		grant(member, null);
		jdbc.update("update pro_voucher set active = true, starts_at = now() - interval '1 hour', ends_at = now() + interval '6 days' where code = 'MAXLAUNCH'");
		// 30% launch (174.000đ) beats 20% lifetime (199.000đ); the voucher is recorded, not both.
		order(member, "MAX_3M").andExpect(jsonPath("$.amountVnd").value(174000))
			.andExpect(jsonPath("$.voucherCode").value("MAXLAUNCH"))
			.andExpect(jsonPath("$.discount").value("voucher"));
	}

	@Test
	void givenLifetimePro_whenBuysPro_thenStillRefused_butMaxIsSold() throws Exception {
		AppUser member = existingUser();
		grant(member, null);
		order(member, "PRO_3M").andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("already_lifetime"));
		order(member, "MAX_1M").andExpect(status().isCreated());
	}

	// --- 4. Gifted / referral Pro → Max: frozen, never revoked ---------------------------------------------------

	@Test
	void givenGiftedPro_whenBuysMax_thenGiftDaysFrozenNotRevoked() throws Exception {
		AppUser member = existingUser();
		tx.executeWithoutResult(s -> entitlements.grantDays(member.id(), EntitlementSource.GIFT, 20, "gift TEST"));
		tx.executeWithoutResult(s -> entitlements.grantDays(member.id(), EntitlementSource.REFERRAL, 10, "referral"));

		buy(member, "MAX_1M");

		assertThat(rows(member, "PRO")).hasSize(2).allSatisfy(r -> assertThat(r.get("expires_at")).isNotNull());
		assertThat(timeline(member).frozenProDays()).isEqualTo(30);
		assertThat(jdbc.queryForObject("select count(*) from entitlement where user_id = ? and revoked_at is not null",
				Integer.class, member.id())).isZero();
	}

	// --- 5. Max 10 days left → Max 1 month: appended -----------------------------------------------------------

	@Test
	void givenMax10DaysLeft_whenBuysMax1Month_thenNewEndIsOldEndPlusOneMonth() throws Exception {
		AppUser member = existingUser();
		// Postgres keeps microseconds and rounds the rest; truncate first so the expected end matches what is stored.
		Instant oldEnd = Instant.now().plus(Duration.ofDays(10)).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
		jdbc.update("insert into entitlement (user_id, plan, source, starts_at, expires_at) values (?, 'MAX', 'MANUAL', ?, ?)",
				member.id(), Timestamp.from(Instant.now().minus(Duration.ofDays(20))), Timestamp.from(oldEnd));

		buy(member, "MAX_1M");

		assertThat(timeline(member).maxUntil()).isEqualTo(plusMonths(oldEnd.truncatedTo(java.time.temporal.ChronoUnit.MICROS), 1));
	}

	// --- 6. Max active → buy Pro: queued after Max and after frozen Pro -------------------------------------------

	@Test
	void givenMaxWithFrozenPro_whenBuysPro3Months_thenProQueuedAfterMaxAndFrozenPro() throws Exception {
		AppUser member = proForDays(50);
		buy(member, "MAX_1M");
		AccessTimeline before = timeline(member);

		buy(member, "PRO_3M");

		List<Map<String, Object>> pro = rows(member, "PRO");
		Map<String, Object> bought = pro.getLast();
		assertThat(at(bought.get("starts_at"))).isEqualTo(before.proAfterMaxUntil());
		assertThat(at(bought.get("expires_at"))).isEqualTo(plusMonths(before.proAfterMaxUntil(), 3));
		assertThat(timeline(member).maxUntil()).isEqualTo(before.maxUntil());
		assertThat(timeline(member).proAfterMaxUntil()).isEqualTo(at(bought.get("expires_at")));
	}

	@Test
	void givenMaxOnly_whenBuysPro_thenProStartsWhenMaxEnds() throws Exception {
		AppUser member = existingUser();
		buy(member, "MAX_1M");
		Instant maxEnd = timeline(member).maxUntil();

		buy(member, "PRO_3M");

		Map<String, Object> pro = rows(member, "PRO").getFirst();
		assertThat(at(pro.get("starts_at"))).isEqualTo(maxEnd);
		assertThat(timeline(member).frozenProDays()).isBetween(89L, 92L);
	}

	// --- 7. Max expires: fallback, progress kept, completed items read-only -----------------------------------------

	@Test
	void givenFreeMemberWhoUsedMax_whenMaxEnds_thenOneItemContinuesAsTrial_othersReadOnly_newOnesLocked()
			throws Exception {
		AppUser member = existingUser();
		buy(member, "MAX_1M");
		tx.executeWithoutResult(s -> {
			assertThat(features.start(member.id(), Feature.REVIEW_PR, "pr-a").reason()).isEqualTo(FeatureAccess.Reason.MAX);
			assertThat(features.start(member.id(), Feature.REVIEW_PR, "pr-b").reason()).isEqualTo(FeatureAccess.Reason.MAX);
			assertThat(features.start(member.id(), Feature.PROJECT_FULL, "shop").reason()).isEqualTo(FeatureAccess.Reason.MAX);
		});

		clock.advance(Duration.ofDays(32));

		// Free has 1 trial: the first re-opened Max item may continue as that trial.
		assertThat(features.canUse(member.id(), Feature.REVIEW_PR, "pr-a").reason()).isEqualTo(FeatureAccess.Reason.TRIAL);
		tx.executeWithoutResult(s -> features.start(member.id(), Feature.REVIEW_PR, "pr-a"));
		assertThat(features.canUse(member.id(), Feature.REVIEW_PR, "pr-a").reason()).isEqualTo(FeatureAccess.Reason.STARTED);
		FeatureAccess b = features.canUse(member.id(), Feature.REVIEW_PR, "pr-b");
		assertThat(b.allowed()).isTrue();
		assertThat(b.readOnly()).isTrue();
		assertThat(b.reason()).isEqualTo(FeatureAccess.Reason.PAST_MAX);
		assertThat(features.canUse(member.id(), Feature.PROJECT_FULL, "shop").readOnly()).isTrue();
		assertThat(features.canUse(member.id(), Feature.REVIEW_PR, "pr-new").reason()).isEqualTo(FeatureAccess.Reason.LOCKED);
		assertThatThrownBy(() -> tx.executeWithoutResult(s -> features.start(member.id(), Feature.REVIEW_PR, "pr-new")))
			.isInstanceOf(ProException.class)
			.hasMessageContaining("Pro Max");
	}

	// --- 9. One pending order; late payment of a replaced Max order still honoured -----------------------------------

	@Test
	void givenOpenMaxOrder_whenMemberSwitchesToPro_thenMaxOrderReplaced_andLatePaymentStillGrantsMax() throws Exception {
		AppUser member = existingUser();
		ResultActions maxOrder = order(member, "MAX_1M");
		String maxCode = read(maxOrder, "$.code");
		order(member, "PRO_3M").andExpect(status().isCreated());
		assertThat(jdbc.queryForObject("select status from payment_order where code = ?", String.class, maxCode))
			.isEqualTo("CANCELLED");

		sepay(maxCode, 99000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		assertThat(timeline(member).max()).isTrue();
	}

	@Test
	void givenMaxOrder_whenWebhookRepeats_thenGrantedOnce() throws Exception {
		AppUser member = existingUser();
		ResultActions created = order(member, "MAX_1M");
		String code = read(created, "$.code");
		sepay(code, 99000).andExpect(jsonPath("$.result").value("CONFIRMED"));
		sepay(code, 99000).andExpect(jsonPath("$.result").value("DUPLICATE"));
		assertThat(rows(member, "MAX")).hasSize(1);
		getAs(admin(), "/api/admin/pro/orders?q=" + member.email())
			.andExpect(jsonPath("$.items[0].tier").value("MAX"))
			.andExpect(jsonPath("$.items[0].plan").value("MAX_1M"));
	}

	// --- trial counting -------------------------------------------------------------------------------------------

	@Test
	void givenFreeMember_whenStartsItems_thenOneTrialSpentOnFirstStartOnly() throws Exception {
		AppUser member = existingUser();
		assertThat(features.canUse(member.id(), Feature.REVIEW_PR, "pr-1"))
			.isEqualTo(new FeatureAccess(true, false, FeatureAccess.Reason.TRIAL, 0, 1));
		// Looking spends nothing.
		assertThat(features.canUse(member.id(), Feature.REVIEW_PR, "pr-1").trialsUsed()).isZero();

		tx.executeWithoutResult(s -> features.start(member.id(), Feature.REVIEW_PR, "pr-1"));
		tx.executeWithoutResult(s -> features.start(member.id(), Feature.REVIEW_PR, "pr-1"));

		assertThat(features.canUse(member.id(), Feature.REVIEW_PR, "pr-1"))
			.isEqualTo(new FeatureAccess(true, false, FeatureAccess.Reason.STARTED, 1, 1));
		assertThat(features.canUse(member.id(), Feature.REVIEW_PR, "pr-2").reason()).isEqualTo(FeatureAccess.Reason.LOCKED);
		// Each feature counts its own trials; projects have none.
		assertThat(features.canUse(member.id(), Feature.INCIDENT_LAB, "lab-1").reason()).isEqualTo(FeatureAccess.Reason.TRIAL);
		assertThat(features.canUse(member.id(), Feature.PROJECT_FULL, "shop").reason()).isEqualTo(FeatureAccess.Reason.LOCKED);
		getAs(member, "/api/pro/features/review-pr?item=pr-2").andExpect(jsonPath("$.allowed").value(false))
			.andExpect(jsonPath("$.reason").value("LOCKED"))
			.andExpect(jsonPath("$.trialsLeft").value(0));
	}

	@Test
	void givenPro_thenThreeTrialsPerFeature_andMaxOrStaffUnlimited() throws Exception {
		AppUser pro = proUser();
		for (String item : List.of("a", "b", "c")) {
			tx.executeWithoutResult(s -> features.start(pro.id(), Feature.INCIDENT_LAB, item));
		}
		assertThat(features.canUse(pro.id(), Feature.INCIDENT_LAB, "d").reason()).isEqualTo(FeatureAccess.Reason.LOCKED);
		assertThat(features.canUse(pro.id(), Feature.INCIDENT_LAB, "c").trialsUsed()).isEqualTo(3);

		AppUser max = existingUser();
		buy(max, "MAX_1M");
		assertThat(features.canUse(max.id(), Feature.PROJECT_FULL, "shop").reason()).isEqualTo(FeatureAccess.Reason.MAX);
		assertThat(features.canUse(admin().id(), Feature.REVIEW_PR, "x").reason()).isEqualTo(FeatureAccess.Reason.STAFF);
	}

	// --- gift and admin grants ----------------------------------------------------------------------------------------

	@Test
	void givenMaxGiftCode_whenProMemberRedeems_thenMaxDaysOnTop_proFrozen() throws Exception {
		AppUser admin = admin();
		String code = "MAXGIFT" + UUID.randomUUID().toString().substring(0, 6).toUpperCase().replace("-", "0");
		postJson(admin, "/api/admin/pro/gifts", "{\"code\":\"" + code + "\",\"days\":14,\"maxRedemptions\":5,"
				+ "\"unlockAfterCards\":0,\"newMembersOnly\":false,\"tier\":\"MAX\"}")
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.tier").value("MAX"));
		AppUser member = proForDays(50);

		postJson(member, "/api/pro/gift", "{\"code\":\"" + code + "\"}").andExpect(jsonPath("$.status").value("unlocked"))
			.andExpect(jsonPath("$.tier").value("MAX"));

		AccessTimeline t = timeline(member);
		assertThat(t.max()).isTrue();
		assertThat(Duration.between(Instant.now(), t.maxUntil()).toDays()).isBetween(13L, 14L);
		assertThat(t.frozenProDays()).isEqualTo(50);
		assertThat(rows(member, "MAX").getFirst().get("source")).isEqualTo("GIFT");
	}

	@Test
	void givenAdmin_whenGrantsMax_thenTimelineShowsMaxThenPro() throws Exception {
		AppUser member = proForDays(50);
		postJson(admin(), "/api/admin/pro/grants/max", "{\"email\":\"" + member.email() + "\",\"days\":30,\"notify\":false}")
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.maxUntil").isNotEmpty());

		getAs(admin(), "/api/admin/pro/users/" + member.id() + "/timeline").andExpect(jsonPath("$.max").value(true))
			.andExpect(jsonPath("$.proAfterMax").value(true))
			.andExpect(jsonPath("$.proAfterMaxDays").value(50))
			.andExpect(jsonPath("$.periods.length()").value(2))
			.andExpect(jsonPath("$.periods[?(@.plan == 'PRO')].shifted").value(1));
	}

	// --- launch switch ------------------------------------------------------------------------------------------------

	@Nested
	class LaunchSwitch {

		@BeforeEach
		void off() {
			setLaunched(false);
		}

		@Test
		void givenSwitchOff_thenMaxInvisibleToGuestsAndMembers_andOrdersRefused_butTrialsWork() throws Exception {
			AppUser member = existingUser();
			mvc.perform(get("/api/pro/plans")).andExpect(jsonPath("$.plans[?(@.tier == 'MAX')]").isEmpty());
			getAs(member, "/api/pro/plans").andExpect(jsonPath("$.plans[?(@.tier == 'MAX')]").isEmpty());
			getAs(member, "/api/pro/status").andExpect(jsonPath("$.plans[?(@.tier == 'MAX')]").isEmpty())
				.andExpect(jsonPath("$.maxVisible").value(false));
			order(member, "MAX_1M").andExpect(status().isBadRequest());
			// Trials do not wait for the launch: a free member still gets their 1 trial item.
			assertThat(features.canUse(member.id(), Feature.REVIEW_PR, "pr-1").reason())
				.isEqualTo(FeatureAccess.Reason.TRIAL);
		}

		@Test
		void givenSwitchOff_thenStaffPreviewsMaxCheckout() throws Exception {
			AppUser owner = existingUser(SystemRole.OWNER);
			getAs(owner, "/api/pro/plans").andExpect(jsonPath("$.plans[?(@.code == 'MAX_1M')].priceVnd").value(99000));
			getAs(owner, "/api/pro/status").andExpect(jsonPath("$.maxVisible").value(true))
				.andExpect(jsonPath("$.plans[?(@.code == 'MAX_12M')].priceVnd").value(699000));
			order(owner, "MAX_1M").andExpect(status().isCreated()).andExpect(jsonPath("$.amountVnd").value(99000));
			assertThat(features.canUse(owner.id(), Feature.REVIEW_PR, "pr-1").reason()).isEqualTo(FeatureAccess.Reason.STAFF);
		}

		@Test
		void givenSwitchOff_whenMemberRedeemsMaxGift_thenNotFound() throws Exception {
			String code = "MAXHIDE" + UUID.randomUUID().toString().substring(0, 6).toUpperCase().replace("-", "0");
			postJson(admin(), "/api/admin/pro/gifts", "{\"code\":\"" + code + "\",\"days\":7,\"maxRedemptions\":5,"
					+ "\"unlockAfterCards\":0,\"newMembersOnly\":false,\"tier\":\"MAX\"}")
				.andExpect(status().isCreated());
			postJson(existingUser(), "/api/pro/gift", "{\"code\":\"" + code + "\"}")
				.andExpect(jsonPath("$.error").value("gift_not_found"));
		}

		@Test
		void givenOwner_whenSwitchesOn_thenLaunchOfferRuns7DaysFromNow_onceOnly() throws Exception {
			mvc.perform(put("/api/admin/pro/max-launch").with(signedInAs(admin())).with(xsrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}")).andExpect(status().isForbidden());
			AppUser owner = existingUser(SystemRole.OWNER);
			ResultActions on = mvc.perform(put("/api/admin/pro/max-launch").with(signedInAs(owner)).with(xsrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"))
				.andExpect(jsonPath("$.enabled").value(true));
			Instant launchedAt = Instant.parse(read(on, "$.launchedAt"));
			assertThat(Instant.parse(read(on, "$.offerEndsAt"))).isEqualTo(launchedAt.plus(Duration.ofDays(7)));

			AppUser member = existingUser();
			mvc.perform(get("/api/pro/plans"))
				.andExpect(jsonPath("$.plans[?(@.code == 'MAX_1M')].maxDiscount.priceVnd").value(69000))
				.andExpect(jsonPath("$.plans[?(@.code == 'MAX_1M')].maxDiscount.kind").value("launch"));
			order(member, "MAX_1M").andExpect(jsonPath("$.amountVnd").value(69000))
				.andExpect(jsonPath("$.voucherCode").value("MAXLAUNCH"));

			// Off then on again: the offer window is never restarted.
			mvc.perform(put("/api/admin/pro/max-launch").with(signedInAs(owner)).with(xsrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":false}"));
			clock.advance(Duration.ofDays(8));
			ResultActions again = mvc.perform(put("/api/admin/pro/max-launch").with(signedInAs(owner)).with(xsrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"));
			assertThat(Instant.parse(read(again, "$.launchedAt"))).isEqualTo(launchedAt);
			getAs(existingUser(), "/api/pro/status")
				.andExpect(jsonPath("$.plans[?(@.code == 'MAX_1M')].maxDiscount").value(org.hamcrest.Matchers.contains((Object) null)));
		}

	}

}
