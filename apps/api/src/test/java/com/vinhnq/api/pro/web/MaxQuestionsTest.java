package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.MaxQuestions;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Max-only interview questions (access max, 21/12/2026): who opens them at the web proxy's view gate. Dates of the paid
 * Pro rows are set explicitly around {@link MaxQuestions#PAID_PRO_CUTOFF}, so the tests do not depend on today.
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

	/** A Pro entitlement of {@code source} whose row was created at {@code createdAt}. */
	private AppUser proSince(EntitlementSource source, Instant createdAt) {
		AppUser user = existingUser();
		long id = tx.execute(s -> entitlements.grant(user.id(), source, null, null, null, "test", null));
		jdbc.update("update entitlement set created_at = ? where id = ?", java.sql.Timestamp.from(createdAt), id);
		return user;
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
	void givenProPaidBeforeTheCutoff_thenMaxQuestionIsReadable() throws Exception {
		AppUser early = proSince(EntitlementSource.PAYMENT, MaxQuestions.PAID_PRO_CUTOFF.minus(10, ChronoUnit.DAYS));
		view(early, "max").andExpect(status().isOk());
		session(early).andExpect(jsonPath("$.maxQuestions").value(true));
		getAs(early, "/api/me").andExpect(jsonPath("$.maxQuestions").value(true));
	}

	@Test
	void givenProPaidOnOrAfterTheCutoff_thenMaxQuestionIsLockedWithMaxRequired() throws Exception {
		for (Instant paid : new Instant[] { MaxQuestions.PAID_PRO_CUTOFF, MaxQuestions.PAID_PRO_CUTOFF.plusSeconds(3600) }) {
			AppUser late = proSince(EntitlementSource.PAYMENT, paid);
			view(late, "max").andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("max_required"));
			session(late).andExpect(jsonPath("$.maxQuestions").value(false));
			// The same member still reads ordinary Pro questions.
			view(late, "pro_only").andExpect(status().isOk());
		}
	}

	@Test
	void givenGiftedOrGrantedPro_evenBeforeTheCutoff_thenMaxQuestionIsLocked() throws Exception {
		Instant early = MaxQuestions.PAID_PRO_CUTOFF.minus(10, ChronoUnit.DAYS);
		for (EntitlementSource source : new EntitlementSource[] { EntitlementSource.GIFT, EntitlementSource.MANUAL,
				EntitlementSource.REFERRAL }) {
			AppUser gifted = proSince(source, early);
			view(gifted, "max").andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("max_required"));
			session(gifted).andExpect(jsonPath("$.maxQuestions").value(false));
		}
	}

	@Test
	void givenExpiredEarlyPaidPro_thenNoLongerReadable() throws Exception {
		AppUser user = existingUser();
		Instant early = MaxQuestions.PAID_PRO_CUTOFF.minus(40, ChronoUnit.DAYS);
		long id = tx.execute(s -> entitlements.grant(user.id(), EntitlementSource.PAYMENT, early,
				early.plus(30, ChronoUnit.DAYS), null, "test", null));
		jdbc.update("update entitlement set created_at = ?, expires_at = ? where id = ?", java.sql.Timestamp.from(early),
				java.sql.Timestamp.from(Instant.now().minusSeconds(60)), id);
		// A later paid Pro (bought after the cutoff) keeps Pro but not the Max-only questions.
		AppUser renewed = user;
		long later = tx.execute(s -> entitlements.grant(renewed.id(), EntitlementSource.PAYMENT, null, null, null, "test", null));
		jdbc.update("update entitlement set created_at = ? where id = ?",
				java.sql.Timestamp.from(MaxQuestions.PAID_PRO_CUTOFF.plusSeconds(60)), later);
		view(user, "max").andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("max_required"));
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
