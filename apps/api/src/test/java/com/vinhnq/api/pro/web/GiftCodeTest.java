package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.application.GiftCodeService;
import com.vinhnq.api.pro.application.GiftCodeService.Outcome;
import com.vinhnq.api.pro.application.GiftSweep;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.user.domain.AppUser;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Pro gift codes (mã tặng Pro): admin create/validate, the member's redeem box with each error, the reservation that
 * unlocks after N new questions (cards learned before the redemption never count), expiry that frees the slot, the
 * atomic slot cap under concurrency, stacking after paid Pro, and the admin counts. Time is driven explicitly: the
 * sweep and {@code settle} take the instant to judge at.
 */
class GiftCodeTest extends ProSupport {

	private static final SecureRandom RANDOM = new SecureRandom();

	@Autowired
	GiftCodeService gifts;

	@Autowired
	GiftSweep sweep;

	private AppUser admin;

	@BeforeEach
	void setUp() {
		admin = admin();
		jdbc.update("update pro_promo set active = false");
		jdbc.update("update pro_plan set price_vnd = 79000, months = 3, active = true where code = 'PRO_3M'");
	}

	@AfterEach
	void promoDefault() {
		jdbc.update("update pro_promo set active = true");
	}

	// --- admin ------------------------------------------------------------------------------------------------

	@Test
	void givenAdmin_whenCreatingCodes_thenNormalizedValidatedAuditedAndListed() throws Exception {
		String code = randomCode();
		postJson(admin, "/api/admin/pro/gifts", "{\"code\":\" " + code.toLowerCase() + " \",\"maxRedemptions\":20,"
				+ "\"campaign\":\"Threads 13/12\"}")
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.code").value(code))
			.andExpect(jsonPath("$.days").value(30))
			.andExpect(jsonPath("$.unlockAfterCards").value(5))
			.andExpect(jsonPath("$.newMembersOnly").value(true))
			.andExpect(jsonPath("$.slotsLeft").value(20))
			.andExpect(jsonPath("$.campaign").value("Threads 13/12"))
			.andExpect(jsonPath("$.createdBy.email").value(admin.email()));
		assertThat(auditRows("pro.gift.create", "pro_gift:" + id(code))).isEqualTo(1);

		postJson(admin, "/api/admin/pro/gifts", "{\"code\":\"" + code + "\",\"maxRedemptions\":5}")
			.andExpect(status().isConflict());
		postJson(admin, "/api/admin/pro/gifts", "{\"code\":\"AB1\",\"maxRedemptions\":5}").andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/pro/gifts", "{\"code\":\"" + randomCode() + "\"}").andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/pro/gifts", "{\"code\":\"" + randomCode() + "\",\"maxRedemptions\":5,\"days\":0}")
			.andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/pro/gifts", "{\"code\":\"" + randomCode() + "\",\"maxRedemptions\":5,"
				+ "\"unlockAfterCards\":-1}").andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/pro/gifts", "{\"code\":\"" + randomCode() + "\",\"maxRedemptions\":5,"
				+ "\"validFrom\":\"2026-12-13T00:00:00+07:00\",\"validUntil\":\"2026-12-12T00:00:00+07:00\"}")
			.andExpect(status().isBadRequest());
		postJson(existingUser(), "/api/admin/pro/gifts", "{\"code\":\"" + randomCode() + "\",\"maxRedemptions\":5}")
			.andExpect(status().isForbidden());

		getAs(admin, "/api/admin/pro/gifts?page=0&size=5").andExpect(status().isOk())
			.andExpect(jsonPath("$.items[0].code").value(code))
			.andExpect(jsonPath("$.total").isNumber());
	}

	// --- happy path -------------------------------------------------------------------------------------------

	@Test
	void givenServerRecordedLearning_whenItReachesTheThreshold_thenUnlocksExactlyThereOnceWithMailAndEvents()
			throws Exception {
		String code = gift("\"maxRedemptions\":10,\"days\":30,\"campaign\":\"Threads 13/12\"");
		AppUser member = existingUser();
		getAs(member, "/api/pro/gift").andExpect(status().isNoContent());

		redeem(member, code.toLowerCase()).andExpect(status().isOk())
			.andExpect(jsonPath("$.code").value(code))
			.andExpect(jsonPath("$.status").value("reserved"))
			.andExpect(jsonPath("$.needed").value(5))
			.andExpect(jsonPath("$.learned").value(0))
			.andExpect(jsonPath("$.campaign").value("Threads 13/12"));
		Instant redeemedAt = redeemedAt(code, member);

		// Before the redemption: never counts.
		questionRead(member, "java/old-one", redeemedAt.minusSeconds(60));
		codeRun(member, "old-exercise", "DONE", redeemedAt.minusSeconds(1));
		// Browser-synced progress alone never counts, however much it claims.
		progress(member, Map.of("kb-a", Instant.now().toEpochMilli(), "kb-b", Instant.now().toEpochMilli(), "kb-c",
				Instant.now().toEpochMilli(), "kb-d", Instant.now().toEpochMilli(), "kb-e", Instant.now().toEpochMilli(),
				"kb-f", Instant.now().toEpochMilli()));
		// After it: q1 read twice (two days) and its Pro answer served = 1 item; a failed run does not count.
		Instant after = redeemedAt.plusSeconds(5);
		questionRead(member, "java/q1", after);
		questionRead(member, "java/q1", after.plus(Duration.ofDays(1)));
		questionView(member, "java/q1", after);
		questionRead(member, "java/q4", after);
		codeRun(member, "ex-1", "DONE", after);
		codeRun(member, "ex-2", "FAILED", after);
		challenge(member, after);
		assertThat(gifts.settle(redemptionId(code, member), Instant.now())).isEqualTo(Outcome.WAITING);
		getAs(member, "/api/pro/gift").andExpect(jsonPath("$.status").value("reserved"))
			.andExpect(jsonPath("$.learned").value(4));
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("MEMBER"));

		// The fifth distinct item, exactly at the redemption instant: the next read unlocks at once.
		questionRead(member, "spring/q2", redeemedAt);
		getAs(member, "/api/pro/gift").andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("unlocked"))
			.andExpect(jsonPath("$.learned").value(5))
			.andExpect(jsonPath("$.proUntil").isNotEmpty());
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO"));
		assertThat(jdbc.queryForObject("select count(*) from entitlement where user_id = ? and source = 'GIFT'",
				Integer.class, member.id())).isEqualTo(1);
		Timestamp end = jdbc.queryForObject("select expires_at from entitlement where user_id = ? and source = 'GIFT'",
				Timestamp.class, member.id());
		assertThat(Duration.between(Instant.now(), end.toInstant()).toDays()).isBetween(29L, 30L);

		// More items afterwards change nothing.
		questionRead(member, "spring/q3", after);
		// Idempotent: the sweep, a direct settle and a second redeem change nothing.
		sweep.run(Instant.now());
		assertThat(gifts.settle(redemptionId(code, member), Instant.now())).isEqualTo(Outcome.DONE);
		redeem(member, code).andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("gift_already_used"));
		assertThat(jdbc.queryForObject("select count(*) from entitlement where user_id = ?", Integer.class, member.id()))
			.isEqualTo(1);

		assertThat(lastMailTo(member.email()).text()).contains(code).contains("Threads 13/12");
		assertThat(auditRows("pro.gift.redeem", "pro_gift:" + id(code))).isEqualTo(1);
		assertThat(auditRows("pro.gift.unlock", "pro_gift:" + id(code))).isEqualTo(1);
		assertThat(funnel(member, "gift_redeemed", code)).isEqualTo(1);
		assertThat(funnel(member, "gift_unlocked", code)).isEqualTo(1);
	}

	@Test
	void givenUnlockAfterZero_whenRedeeming_thenProAtOnce() throws Exception {
		String code = gift("\"maxRedemptions\":3,\"days\":7,\"unlockAfterCards\":0");
		AppUser member = existingUser();

		redeem(member, code).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("unlocked"));

		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO"));
	}

	// --- errors -----------------------------------------------------------------------------------------------

	@Test
	void givenUnusableCodes_whenRedeeming_thenEachClearErrorAndNoSlotTaken() throws Exception {
		Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		String expired = gift("\"maxRedemptions\":5,\"validFrom\":\"" + now.minus(Duration.ofDays(3))
				+ "\",\"validUntil\":\"" + now.minus(Duration.ofDays(1)) + "\"");
		String future = gift("\"maxRedemptions\":5,\"validFrom\":\"" + now.plus(Duration.ofDays(1)) + "\"");
		String off = gift("\"maxRedemptions\":5");
		postJson(admin, "/api/admin/pro/gifts/" + id(off) + "/deactivate", "").andExpect(status().isOk())
			.andExpect(jsonPath("$.active").value(false));
		assertThat(auditRows("pro.gift.deactivate", "pro_gift:" + id(off))).isEqualTo(1);
		String full = gift("\"maxRedemptions\":1,\"unlockAfterCards\":0");
		redeem(existingUser(), full).andExpect(status().isOk());
		AppUser member = existingUser();

		redeem(member, "NOSUCH" + RANDOM.nextInt(100_000)).andExpect(status().isNotFound())
			.andExpect(jsonPath("$.error").value("gift_not_found"));
		redeem(member, "bad-code!").andExpect(status().isNotFound()).andExpect(jsonPath("$.error").value("gift_not_found"));
		redeem(member, off).andExpect(status().isNotFound()).andExpect(jsonPath("$.error").value("gift_not_found"));
		redeem(member, future).andExpect(status().isNotFound()).andExpect(jsonPath("$.error").value("gift_not_found"));
		redeem(member, expired).andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("gift_expired"));
		redeem(member, full).andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("gift_used_up"));

		assertThat(jdbc.queryForObject("select count(*) from pro_gift_redemption where user_id = ?", Integer.class,
				member.id())).isZero();
		getAs(member, "/api/pro/gift").andExpect(status().isNoContent());
	}

	@Test
	void givenNewMembersOnly_whenSomeoneWhoEverHadPro_thenRefused_butAllowedWhenTheAdminSaysSo() throws Exception {
		String newOnly = gift("\"maxRedemptions\":5");
		String open = gift("\"maxRedemptions\":5,\"newMembersOnly\":false");
		AppUser hadPro = existingUser();
		// An old grant that already ended still counts as "had Pro".
		tx.executeWithoutResult(s -> entitlements.grant(hadPro.id(), EntitlementSource.MANUAL,
				Instant.now().minus(Duration.ofDays(40)), Instant.now().minus(Duration.ofDays(10)), null, "old", null));

		redeem(hadPro, newOnly).andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("gift_new_members_only"));
		redeem(hadPro, open).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("reserved"));
	}

	@Test
	void givenReservedCode_whenRedeemingAgain_thenSameReservationAndOneSlot() throws Exception {
		String code = gift("\"maxRedemptions\":5");
		AppUser member = existingUser();

		redeem(member, code).andExpect(status().isOk());
		redeem(member, code).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("reserved"));

		assertThat(slotsTaken(code)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from pro_gift_redemption where user_id = ?", Integer.class,
				member.id())).isEqualTo(1);
	}

	/**
	 * Given two reserved codes for new members, when the first one opens, then the second closes, gives its slot back
	 * and says why; a member who pays while learning still gets their gift.
	 */
	@Test
	void givenNewMembersOnlyReserved_whenTheMemberGotAnotherGiftMeanwhile_thenOnlyOneOpens_butPayingKeepsIt()
			throws Exception {
		String first = gift("\"maxRedemptions\":5,\"days\":7,\"unlockAfterCards\":1");
		String second = gift("\"maxRedemptions\":5,\"days\":7,\"unlockAfterCards\":1");
		AppUser member = existingUser();
		redeem(member, first).andExpect(jsonPath("$.status").value("reserved"));
		redeem(member, second).andExpect(jsonPath("$.status").value("reserved"));
		questionRead(member, "java/q1", Instant.now().plusSeconds(1));

		redeem(member, first).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("unlocked"));
		redeem(member, second).andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("gift_new_members_only"));
		getAs(member, "/api/pro/gift").andExpect(jsonPath("$.status").value("expired"))
			.andExpect(jsonPath("$.closedEarly").value(true));
		redeem(member, second).andExpect(jsonPath("$.error").value("gift_new_members_only"));
		assertThat(giftGrants(member)).isEqualTo(1);
		assertThat(slotsTaken(second)).isZero();

		AppUser buyer = existingUser();
		redeem(buyer, first).andExpect(jsonPath("$.status").value("reserved"));
		tx.executeWithoutResult(s -> entitlements.grant(buyer.id(), EntitlementSource.PAYMENT, Instant.now(),
				Instant.now().plus(Duration.ofDays(90)), null, "paid", null));
		questionRead(buyer, "java/q1", Instant.now().plusSeconds(1));
		redeem(buyer, first).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("unlocked"));
		assertThat(giftGrants(buyer)).isEqualTo(1);
	}

	// --- concurrency ------------------------------------------------------------------------------------------

	@Test
	void givenOneSlotLeft_whenTwoMembersRedeemAtTheSameTime_thenExactlyOneWins() throws Exception {
		for (int round = 0; round < 3; round++) {
			String code = gift("\"maxRedemptions\":2");
			redeem(existingUser(), code).andExpect(status().isOk());
			AppUser first = existingUser();
			AppUser second = existingUser();
			CountDownLatch start = new CountDownLatch(1);
			ExecutorService pool = Executors.newFixedThreadPool(2);
			try {
				List<Future<String>> results = new ArrayList<>();
				for (AppUser member : List.of(first, second)) {
					Callable<String> attempt = () -> {
						start.await();
						try {
							gifts.redeem(member, code);
							return "ok";
						}
						catch (ProException ex) {
							return ex.code();
						}
					};
					results.add(pool.submit(attempt));
				}
				start.countDown();
				List<String> outcomes = new ArrayList<>();
				for (Future<String> result : results) {
					outcomes.add(result.get());
				}
				assertThat(outcomes).containsExactlyInAnyOrder("ok", "gift_used_up");
			}
			finally {
				pool.shutdownNow();
			}
			assertThat(slotsTaken(code)).isEqualTo(2);
			assertThat(jdbc.queryForObject("select count(*) from pro_gift_redemption r join pro_gift_code g"
					+ " on g.id = r.code_id where g.code = ?", Integer.class, code)).isEqualTo(2);
		}
	}

	// --- expiry -----------------------------------------------------------------------------------------------

	@Test
	void givenReservationNotUnlockedIn7Days_whenSwept_thenExpiredSlotFreedAndMemberToldOnReturn() throws Exception {
		String code = gift("\"maxRedemptions\":1");
		AppUser member = existingUser();
		redeem(member, code).andExpect(status().isOk());
		redeem(existingUser(), code).andExpect(jsonPath("$.error").value("gift_used_up"));
		Instant redeemedAt = jdbc.queryForObject("select redeemed_at from pro_gift_redemption where id = ?",
				Timestamp.class, redemptionId(code, member)).toInstant();

		assertThat(gifts.settle(redemptionId(code, member), redeemedAt.plus(Duration.ofDays(7)).minusSeconds(1)))
			.isEqualTo(Outcome.WAITING);
		assertThat(sweep.run(redeemedAt.plus(Duration.ofDays(7)))).containsKey(Outcome.EXPIRED);

		assertThat(slotsTaken(code)).isZero();
		getAs(member, "/api/pro/gift").andExpect(jsonPath("$.status").value("expired"));
		redeem(member, code).andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("gift_hold_expired"));
		redeem(existingUser(), code).andExpect(status().isOk());
		assertThat(auditRows("pro.gift.expire", "pro_gift:" + id(code))).isEqualTo(1);
		awaitEvents();
		assertThat(funnel(member, "gift_expired", code)).isEqualTo(1);
	}

	// --- paid members -----------------------------------------------------------------------------------------

	@Test
	void givenPaidPro_whenRedeemingAnOpenCode_thenGiftDaysStartWhenThePaidPeriodEnds() throws Exception {
		String code = gift("\"maxRedemptions\":5,\"days\":30,\"newMembersOnly\":false,\"unlockAfterCards\":0");
		AppUser member = existingUser();
		Instant paidEnd = Instant.now().plus(Duration.ofDays(10)).truncatedTo(ChronoUnit.SECONDS);
		tx.executeWithoutResult(s -> entitlements.grant(member.id(), EntitlementSource.PAYMENT, null, paidEnd, null,
				"paid", null));

		redeem(member, code).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("unlocked"));

		Map<String, Object> gift = jdbc.queryForMap(
				"select starts_at, expires_at from entitlement where user_id = ? and source = 'GIFT'", member.id());
		assertThat(((Timestamp) gift.get("starts_at")).toInstant()).isEqualTo(paidEnd);
		assertThat(((Timestamp) gift.get("expires_at")).toInstant()).isEqualTo(paidEnd.plus(Duration.ofDays(30)));
	}

	// --- admin stats ------------------------------------------------------------------------------------------

	@Test
	void givenRedemptionsInEveryState_whenListing_thenCountsSlotsAndPaidAfterUnlock() throws Exception {
		String code = gift("\"maxRedemptions\":4,\"days\":7");
		AppUser payer = existingUser();
		AppUser waiting = existingUser();
		AppUser lapsed = existingUser();
		AppUser unlockedOnly = existingUser();
		for (AppUser member : List.of(payer, waiting, lapsed, unlockedOnly)) {
			redeem(member, code).andExpect(status().isOk());
		}
		for (AppUser member : List.of(payer, unlockedOnly)) {
			Instant after = redeemedAt(code, member).plusSeconds(1);
			for (String question : List.of("java/a", "java/b", "java/c", "java/d", "java/e")) {
				questionRead(member, question, after);
			}
		}
		assertThat(sweep.run(Instant.now()).getOrDefault(Outcome.UNLOCKED, 0)).isGreaterThanOrEqualTo(2);
		assertThat(gifts.settle(redemptionId(code, lapsed), Instant.now().plus(Duration.ofDays(8))))
			.isEqualTo(Outcome.EXPIRED);
		// Unlocked an hour ago (the DB and JVM clocks may differ a little), then paid for 3 months.
		jdbc.update("update pro_gift_redemption set unlocked_at = unlocked_at - interval '1 hour' where code_id = ?",
				id(code));
		String order = read(postJson(payer, "/api/pro/orders", "{\"plan\":\"PRO_3M\"}"), "$.code");
		postJson(admin, "/api/admin/pro/orders/" + order + "/confirm", bankRef(order)).andExpect(status().isOk());

		getAs(admin, "/api/admin/pro/gifts?page=0&size=50").andExpect(status().isOk())
			.andExpect(jsonPath("$.items[?(@.code == '" + code + "')].reserved").value(1))
			.andExpect(jsonPath("$.items[?(@.code == '" + code + "')].unlocked").value(2))
			.andExpect(jsonPath("$.items[?(@.code == '" + code + "')].expired").value(1))
			.andExpect(jsonPath("$.items[?(@.code == '" + code + "')].paidAfter").value(1))
			.andExpect(jsonPath("$.items[?(@.code == '" + code + "')].slotsTaken").value(3))
			.andExpect(jsonPath("$.items[?(@.code == '" + code + "')].slotsLeft").value(1));
	}

	// --- helpers ----------------------------------------------------------------------------------------------

	private org.springframework.test.web.servlet.ResultActions redeem(AppUser member, String code) throws Exception {
		return postJson(member, "/api/pro/gift", "{\"code\":" + json(code) + "}");
	}

	/** Creates a gift code with a fresh random code through the admin API; returns the code. */
	private String gift(String fields) throws Exception {
		String code = randomCode();
		postJson(admin, "/api/admin/pro/gifts", "{\"code\":\"" + code + "\"," + fields + "}")
			.andExpect(status().isCreated());
		return code;
	}

	private int giftGrants(AppUser member) {
		return jdbc.queryForObject("select count(*) from entitlement where user_id = ? and source = 'GIFT'",
				Integer.class, member.id());
	}

	private Instant redeemedAt(String code, AppUser member) {
		return jdbc.queryForObject("select redeemed_at from pro_gift_redemption where id = ?", Timestamp.class,
				redemptionId(code, member)).toInstant();
	}

	/** A question beacon as QuestionReadService records it (one row per Vietnam day). */
	private void questionRead(AppUser member, String question, Instant at) {
		jdbc.update("insert into question_read (user_id, day, question, first_at) values (?, ?, ?, ?)"
				+ " on conflict do nothing", member.id(), java.sql.Date.valueOf(at.atZone(java.time.ZoneId.of(
						"Asia/Ho_Chi_Minh")).toLocalDate()), question, Timestamp.from(at));
	}

	/** A Pro answer served by the proxy (question_view). */
	private void questionView(AppUser member, String question, Instant at) {
		jdbc.update("insert into question_view (user_id, day, question, session_hash, first_at, last_at)"
				+ " values (?, ?, ?, ?, ?, ?)", member.id(), java.sql.Date.valueOf(at.atZone(java.time.ZoneId.of(
						"Asia/Ho_Chi_Minh")).toLocalDate()), question, "a".repeat(64), Timestamp.from(at),
				Timestamp.from(at));
	}

	private void codeRun(AppUser member, String exercise, String status, Instant at) {
		jdbc.update("insert into code_job (id, user_id, exercise, mode, status, source, inputs, time_ms, memory_mb,"
				+ " output_bytes, created_at) values (?, ?, ?, 'RUN', ?, 'class A {}', '{}', 1000, 64, 1000, ?)",
				java.util.UUID.randomUUID(), member.id(), exercise, status, Timestamp.from(at));
	}

	private void challenge(AppUser member, Instant at) {
		jdbc.update("insert into daily_challenge_done (user_id, day, kind, correct, first_correct, at)"
				+ " values (?, ?, 'quiz', true, true, ?)", member.id(), java.sql.Date.valueOf(at.atZone(
						java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate()), Timestamp.from(at));
	}

	/** Replaces the member's synced progress with these cards (key → last answer, epoch ms). */
	private void progress(AppUser member, Map<String, Long> cards) {
		StringBuilder json = new StringBuilder("{\"version\":1,\"nodes\":{},\"reading\":{},\"cards\":{");
		String sep = "";
		for (Map.Entry<String, Long> card : cards.entrySet()) {
			json.append(sep).append('"').append(card.getKey()).append("\":{\"box\":2,\"due\":0,\"at\":")
				.append(card.getValue()).append('}');
			sep = ",";
		}
		json.append("}}");
		jdbc.update("""
				insert into user_progress (user_id, data, version) values (?, cast(? as jsonb), 1)
				on conflict (user_id) do update set data = excluded.data, version = user_progress.version + 1
				""", member.id(), json.toString());
	}

	private long id(String code) {
		return jdbc.queryForObject("select id from pro_gift_code where code = ?", Long.class, code);
	}

	private long redemptionId(String code, AppUser member) {
		return jdbc.queryForObject("select r.id from pro_gift_redemption r join pro_gift_code g on g.id = r.code_id"
				+ " where g.code = ? and r.user_id = ?", Long.class, code, member.id());
	}

	private int slotsTaken(String code) {
		return jdbc.queryForObject("select slots_taken from pro_gift_code where code = ?", Integer.class, code);
	}

	private int funnel(AppUser member, String event, String code) {
		awaitEvents();
		return jdbc.queryForObject("select count(*) from funnel_event where user_id = ? and event = ? and detail = ?",
				Integer.class, member.id(), event, code.toLowerCase());
	}

	private static String randomCode() {
		String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
		StringBuilder code = new StringBuilder("G");
		for (int i = 0; i < 9; i++) {
			code.append(alphabet.charAt(RANDOM.nextInt(alphabet.length())));
		}
		return code.toString();
	}

}
