package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.MaxQuestions;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Max-only interview questions (access max, 21/12/2026): who opens them at the web proxy's view gate. Early buyers
 * (22/12/2026) keep them with any active Pro. Order dates are set explicitly around
 * {@link MaxQuestions#EARLY_BUYER_CUTOFF}, so the tests do not depend on today.
 */
class MaxQuestionsTest extends ProSupport {

	private static final String QUESTION = "system-design/max-only-q";

	private ResultActions view(AppUser user, String access) throws Exception {
		return mvc.perform(post("/api/internal/pro/views").header("X-Content-Token", TOKEN)
			.with(signedInAs(user))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\":\"" + QUESTION + "\",\"access\":\"" + access + "\"}"));
	}

	private ResultActions session(AppUser user) throws Exception {
		return getAs(user, "/api/auth/session");
	}

	private static final Instant CUTOFF = MaxQuestions.EARLY_BUYER_CUTOFF;

	private static final Instant EARLY = CUTOFF.minus(10, ChronoUnit.DAYS);

	/** A confirmed Pro order placed at {@code createdAt}; @return its id. */
	private long order(AppUser user, String plan, Instant createdAt) {
		return jdbc.queryForObject("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, promo, status,
				                           created_at, expires_at, confirmed_at)
				values (?, ?, ?, 39000, 39000, 1, false, 'CONFIRMED', ?, ?, ?) returning id""", Long.class,
				com.vinhnq.api.pro.domain.MemoCode.generate(new java.security.SecureRandom()),
				user.id(), plan, Timestamp.from(createdAt), Timestamp.from(createdAt.plusSeconds(3600)),
				Timestamp.from(createdAt.plusSeconds(60)));
	}

	/** The paid Pro of a new order placed at {@code orderedAt}, running until {@code until} (null = no end). */
	private long paidPro(AppUser user, Instant orderedAt, Instant until) {
		long order = order(user, "PRO_1M", orderedAt);
		return tx.execute(s -> entitlements.grant(user.id(), EntitlementSource.PAYMENT, orderedAt, until, null, "test", order));
	}

	private AppUser earlyBuyer() {
		AppUser user = existingUser();
		paidPro(user, EARLY, Instant.now().plus(20, ChronoUnit.DAYS));
		return user;
	}

	/** The member's early Pro ran out. */
	private AppUser earlyBuyerWhoseProEnded() {
		AppUser user = earlyBuyer();
		jdbc.update("update entitlement set expires_at = ? where user_id = ?",
				Timestamp.from(Instant.now().minusSeconds(60)), user.id());
		return user;
	}

	private void lifetime(AppUser user) {
		long order = order(user, "PRO_LIFE", CUTOFF.plusSeconds(60));
		tx.executeWithoutResult(s -> entitlements.grantLifetime(user.id(), order, null, "order test"));
	}

	private void assertReads(AppUser user) throws Exception {
		view(user, "max").andExpect(status().isOk());
		session(user).andExpect(jsonPath("$.maxQuestions").value(true));
	}

	private void assertLocked(AppUser user, String error) throws Exception {
		view(user, "max").andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value(error));
		session(user).andExpect(jsonPath("$.maxQuestions").value(false));
	}

	private int trialRows(AppUser user) {
		return jdbc.queryForObject("select count(*) from pro_trial_use where user_id = ?", Integer.class, user.id());
	}

	@Test
	void givenMaxMember_thenMaxQuestionIsReadable() throws Exception {
		AppUser max = existingUser();
		tx.executeWithoutResult(s -> entitlements.grantMax(max.id(), EntitlementSource.MANUAL, 1, 0, null, null, "test"));
		view(max, "max").andExpect(status().isOk());
		session(max).andExpect(jsonPath("$.maxQuestions").value(true));
	}

	@Test
	void givenProOrderedBeforeTheCutoff_thenReadable_everywhereAndNamedAnEarlyBuyerAtCheckout() throws Exception {
		AppUser early = earlyBuyer();
		assertReads(early);
		getAs(early, "/api/me").andExpect(jsonPath("$.maxQuestions").value(true));
		getAs(early, "/api/pro/status").andExpect(jsonPath("$.earlyBuyer").value(true));
	}

	@Test
	void givenOrdersAroundTheCutoff_thenOnlyTheOneBeforeItCounts() throws Exception {
		Instant until = Instant.now().plus(20, ChronoUnit.DAYS);
		AppUser lastSecond = existingUser();
		paidPro(lastSecond, CUTOFF.minusSeconds(1), until);
		assertReads(lastSecond);
		for (Instant ordered : new Instant[] { CUTOFF, CUTOFF.plusSeconds(3600) }) {
			AppUser late = existingUser();
			paidPro(late, ordered, until);
			assertLocked(late, "max_required");
			getAs(late, "/api/pro/status").andExpect(jsonPath("$.earlyBuyer").value(false));
			// The same member still reads ordinary Pro questions.
			view(late, "pro_only").andExpect(status().isOk());
		}
	}

	@Test
	void givenEarlyComboOrder_thenReadable() throws Exception {
		AppUser user = existingUser();
		long order = order(user, com.vinhnq.api.pro.domain.ProCombo.CODE, EARLY);
		tx.executeWithoutResult(s -> entitlements.grant(user.id(), EntitlementSource.PAYMENT, null,
				Instant.now().plus(20, ChronoUnit.DAYS), null, "combo", order));
		assertReads(user);
	}

	@Test
	void givenGiftedOrGrantedProOnly_evenBeforeTheCutoff_thenLocked() throws Exception {
		for (EntitlementSource source : new EntitlementSource[] { EntitlementSource.GIFT, EntitlementSource.MANUAL,
				EntitlementSource.REFERRAL }) {
			AppUser gifted = existingUser();
			tx.executeWithoutResult(s -> entitlements.grant(gifted.id(), source, EARLY, null, null, "test", null));
			jdbc.update("update entitlement set created_at = ? where user_id = ?", Timestamp.from(EARLY), gifted.id());
			assertLocked(gifted, "max_required");
		}
	}

	@Test
	void givenEarlyBuyerWhoseProEnded_thenLocked_untilAnyProRunsAgain() throws Exception {
		AppUser renewed = earlyBuyerWhoseProEnded();
		assertLocked(renewed, "pro_required");
		paidPro(renewed, CUTOFF.plusSeconds(60), Instant.now().plus(20, ChronoUnit.DAYS));
		assertReads(renewed);

		AppUser gifted = earlyBuyerWhoseProEnded();
		tx.executeWithoutResult(s -> entitlements.grantDays(gifted.id(), EntitlementSource.GIFT, 7, "gift"));
		assertReads(gifted);
	}

	@Test
	void givenEarlyBuyer_whenBuysLifetimePro_thenStillReadable() throws Exception {
		AppUser user = earlyBuyer();
		lifetime(user);
		assertReads(user);
	}

	@Test
	void givenNewMember_whenBuysLifetimeProAfterTheCutoff_thenLocked() throws Exception {
		AppUser user = existingUser();
		lifetime(user);
		assertLocked(user, "max_required");
	}

	@Test
	void givenEarlyProRevokedByAnAdmin_thenLocked_evenWithProAgain() throws Exception {
		AppUser user = existingUser();
		long id = paidPro(user, EARLY, Instant.now().plus(20, ChronoUnit.DAYS));
		tx.executeWithoutResult(s -> entitlements.revokeEntitlement(id, null, "refund"));
		assertLocked(user, "pro_required");
		paidPro(user, CUTOFF.plusSeconds(60), Instant.now().plus(20, ChronoUnit.DAYS));
		assertLocked(user, "max_required");
	}

	@Test
	void givenLifetimeProOfAnEarlyBuyerRevokedByAnAdmin_thenLockedWithLaterPro() throws Exception {
		AppUser user = earlyBuyer();
		lifetime(user);
		long id = jdbc.queryForObject("select id from entitlement where user_id = ? and expires_at is null", Long.class,
				user.id());
		tx.executeWithoutResult(s -> entitlements.revokeEntitlement(id, null, "refund"));
		tx.executeWithoutResult(s -> entitlements.grantDays(user.id(), EntitlementSource.GIFT, 7, "gift"));
		assertLocked(user, "max_required");
	}

	@Test
	void givenEarlyOrderNeverPaid_thenLocked() throws Exception {
		AppUser user = existingUser();
		long order = order(user, "PRO_1M", EARLY);
		jdbc.update("update payment_order set status = 'CANCELLED' where id = ?", order);
		tx.executeWithoutResult(s -> entitlements.grantDays(user.id(), EntitlementSource.GIFT, 7, "gift"));
		assertLocked(user, "max_required");
	}

	@Test
	void givenFreeMember_thenLocked_andNoTrialIsSpentOrCanOpenIt() throws Exception {
		AppUser member = existingUser();
		view(member, "max").andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("pro_required"));
		session(member).andExpect(jsonPath("$.maxQuestions").value(false));
		mvc.perform(post("/api/internal/pro/trials").header("X-Content-Token", TOKEN)
			.with(signedInAs(member))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"item\":\"sql/order-id-gaps\",\"access\":\"max\"}")).andExpect(status().isForbidden());
		mvc.perform(post("/api/internal/pro/post-reads").header("X-Content-Token", TOKEN)
			.with(signedInAs(member))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"post\":\"deep-post\",\"access\":\"max\"}")).andExpect(status().isForbidden());
		assertThat(trialRows(member)).isZero();
	}

	@Test
	void givenStaff_thenMaxQuestionIsReadable() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		view(admin, "max").andExpect(status().isOk());
		session(admin).andExpect(jsonPath("$.maxQuestions").value(true));
	}

}
