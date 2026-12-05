package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.application.TrialService;
import com.vinhnq.api.pro.domain.TrialKind;
import com.vinhnq.api.pro.domain.TrialOutcome;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Pro trial of members without Pro: 3 answers, 3 Pro exercises and 1 mock per Vietnam day, each item counted once. */
class ProTrialTest extends ProSupport {

	@Autowired
	TrialService trials;

	private ResultActions view(AppUser user, String question, String purpose) throws Exception {
		return mvc.perform(post("/api/internal/pro/views").header("X-Content-Token", TOKEN)
			.with(signedInAs(user))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\":\"" + question + "\",\"ip\":\"203.0.113.9\",\"country\":\"VN\",\"userAgent\":\"UA\""
					+ (purpose == null ? "" : ",\"purpose\":\"" + purpose + "\"") + "}"));
	}

	private ResultActions readPost(AppUser user, String post, String access) throws Exception {
		return mvc.perform(post("/api/internal/pro/post-reads").header("X-Content-Token", TOKEN)
			.with(signedInAs(user))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"post\":\"" + post + "\"" + (access == null ? "" : ",\"access\":\"" + access + "\"") + "}"));
	}

	private ResultActions viewAccess(AppUser user, String question, String access) throws Exception {
		return mvc.perform(post("/api/internal/pro/views").header("X-Content-Token", TOKEN)
			.with(signedInAs(user))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\":\"" + question + "\",\"access\":\"" + access + "\"}"));
	}

	@Test
	void givenMember_whenReadingProPosts_thenThreeDistinctPerDay_rereadIsFree_andAnswersAreSeparate() throws Exception {
		AppUser member = existingUser();
		readPost(member, "post-a", "pro").andExpect(status().isOk())
			.andExpect(jsonPath("$.pro").value(false))
			.andExpect(jsonPath("$.remaining").value(2))
			.andExpect(jsonPath("$.limit").value(3));
		readPost(member, "post-a", "pro").andExpect(status().isOk()).andExpect(jsonPath("$.remaining").value(2));
		readPost(member, "post-b", null).andExpect(jsonPath("$.remaining").value(1));
		readPost(member, "post-c", "pro").andExpect(jsonPath("$.remaining").value(0));
		readPost(member, "post-d", "pro").andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("pro_required"));
		readPost(member, "post-b", "pro").andExpect(status().isOk());
		assertThat(jdbc.queryForObject("select count(*) from pro_trial_use where user_id = ? and kind = 'POST'",
				Integer.class, member.id())).isEqualTo(3);
		// Post reads never spend the answer trial.
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.trial.posts.used").value(3))
			.andExpect(jsonPath("$.trial.posts.remaining").value(0))
			.andExpect(jsonPath("$.trial.answers.used").value(0));
		readPost(member, "Bad Slug", "pro").andExpect(status().isBadRequest());
	}

	@Test
	void givenPeek_thenNothingIsSpent_andOnlyPostsUnlockedTodayOpen() throws Exception {
		AppUser member = existingUser();
		peek(member, "post-p").andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("pro_required"));
		assertThat(trialRows(member)).isZero();
		readPost(member, "post-p", "pro").andExpect(status().isOk());
		peek(member, "post-p").andExpect(status().isOk()).andExpect(jsonPath("$.remaining").value(2));
		assertThat(trialRows(member)).isEqualTo(1);
		peek(proUser(), "post-q").andExpect(status().isOk()).andExpect(jsonPath("$.pro").value(true));
	}

	private ResultActions peek(AppUser user, String post) throws Exception {
		return mvc.perform(post("/api/internal/pro/post-reads").header("X-Content-Token", TOKEN)
			.with(signedInAs(user))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"post\":\"" + post + "\",\"access\":\"pro\",\"peek\":true}"));
	}

	@Test
	void givenProOnly_thenNoTrialEverUnlocksIt_andNothingIsSpent() throws Exception {
		AppUser member = existingUser();
		readPost(member, "deep-post", "pro_only").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		viewAccess(member, "jvm/deep", "pro_only").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		assertThat(trialRows(member)).isZero();
		AppUser pro = proUser();
		readPost(pro, "deep-post", "pro_only").andExpect(status().isOk()).andExpect(jsonPath("$.pro").value(true));
		viewAccess(pro, "jvm/deep", "pro_only").andExpect(status().isOk());
		readPost(existingUser(SystemRole.ADMIN), "deep-post", "pro_only").andExpect(status().isOk())
			.andExpect(jsonPath("$.pro").value(true));
		assertThat(trialRows(pro)).isZero();
	}

	@Test
	void givenPostTrialUsedUp_whenVietnamMidnightPasses_thenANewDayStarts() {
		AppUser member = existingUser();
		Instant lateEvening = Instant.parse("2026-12-10T16:59:00Z");
		Instant midnight = Instant.parse("2026-12-10T17:00:00Z");
		for (int i = 1; i <= 3; i++) {
			assertThat(trials.use(member.id(), TrialKind.POST, "post-" + i, lateEvening).allowed()).isTrue();
		}
		assertThat(trials.use(member.id(), TrialKind.POST, "post-1", lateEvening).allowed()).isTrue();
		assertThat(trials.use(member.id(), TrialKind.POST, "post-4", lateEvening).allowed()).isFalse();
		TrialOutcome nextDay = trials.use(member.id(), TrialKind.POST, "post-4", midnight);
		assertThat(nextDay.allowed()).isTrue();
		assertThat(nextDay.used()).isEqualTo(1);
		assertThat(trials.usage(member.id(), midnight).posts().remaining()).isEqualTo(2);
	}

	private int trialRows(AppUser user) {
		return jdbc.queryForObject("select count(*) from pro_trial_use where user_id = ?", Integer.class, user.id());
	}

	@Test
	void givenMember_whenOpeningProAnswers_thenThreeDistinctPerDay_andReopeningIsFree() throws Exception {
		AppUser member = existingUser();
		view(member, "jvm/t1", null).andExpect(status().isOk())
			.andExpect(jsonPath("$.trial").value(true))
			.andExpect(jsonPath("$.remaining").value(2));
		view(member, "jvm/t1", null).andExpect(status().isOk()).andExpect(jsonPath("$.remaining").value(2));
		view(member, "jvm/t2", null).andExpect(jsonPath("$.remaining").value(1));
		view(member, "jvm/t3", null).andExpect(jsonPath("$.remaining").value(0));
		view(member, "jvm/t4", null).andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("pro_required"));
		// Already unlocked today: still opens after the trial is used up.
		view(member, "jvm/t2", null).andExpect(status().isOk());
		assertThat(trialRows(member)).isEqualTo(3);
		// Trial views are not Pro views (no sharing alerts, no Pro history).
		assertThat(jdbc.queryForObject("select count(*) from question_view where user_id = ?", Integer.class, member.id()))
			.isZero();
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.trial.answers.used").value(3))
			.andExpect(jsonPath("$.trial.answers.limit").value(3))
			.andExpect(jsonPath("$.trial.answers.remaining").value(0))
			.andExpect(jsonPath("$.trial.code.remaining").value(3))
			.andExpect(jsonPath("$.trial.mock.remaining").value(1))
			.andExpect(jsonPath("$.trial.resetAt").exists());
	}

	@Test
	void givenUsedUpTrial_whenVietnamMidnightPasses_thenANewDayStarts() {
		AppUser member = existingUser();
		// 23:59 in Ho Chi Minh City (UTC+7) on 10/12/2026, then 00:00 on 11/12.
		Instant lateEvening = Instant.parse("2026-12-10T16:59:00Z");
		Instant midnight = Instant.parse("2026-12-10T17:00:00Z");
		for (int i = 1; i <= 3; i++) {
			assertThat(trials.use(member.id(), TrialKind.ANSWER, "jvm/d" + i, lateEvening).allowed()).isTrue();
		}
		TrialOutcome blocked = trials.use(member.id(), TrialKind.ANSWER, "jvm/d4", lateEvening);
		assertThat(blocked.allowed()).isFalse();
		assertThat(blocked.resetAt()).isEqualTo(midnight);
		TrialOutcome nextDay = trials.use(member.id(), TrialKind.ANSWER, "jvm/d4", midnight);
		assertThat(nextDay.allowed()).isTrue();
		assertThat(nextDay.used()).isEqualTo(1);
		assertThat(jdbc.queryForList("select distinct day::text from pro_trial_use where user_id = ? order by 1",
				String.class, member.id())).containsExactly("2026-12-10", "2026-12-11");
	}

	@Test
	void givenProOrStaff_thenTrialNeverApplies() throws Exception {
		AppUser pro = proUser();
		for (int i = 1; i <= 4; i++) {
			view(pro, "jvm/p" + i, null).andExpect(status().isOk()).andExpect(jsonPath("$.trial").value(false));
		}
		assertThat(trialRows(pro)).isZero();
		getAs(pro, "/api/pro/status").andExpect(jsonPath("$.trial").doesNotExist());
		postJson(pro, "/api/pro/trial/mock", "{}").andExpect(status().isOk()).andExpect(jsonPath("$.pro").value(true));
		assertThat(trialRows(pro)).isZero();
		AppUser admin = existingUser(SystemRole.ADMIN);
		view(admin, "jvm/p1", null).andExpect(jsonPath("$.bypass").value(true));
		assertThat(trialRows(admin)).isZero();
	}

	@Test
	void givenMember_whenStartingMocks_thenOnePerDay_andProAnswersInsideItNeedTheMock() throws Exception {
		AppUser member = existingUser();
		view(member, "jvm/m1", "mock").andExpect(status().isForbidden());
		postJson(member, "/api/pro/trial/mock", "{}").andExpect(status().isOk())
			.andExpect(jsonPath("$.pro").value(false))
			.andExpect(jsonPath("$.used").value(1))
			.andExpect(jsonPath("$.remaining").value(0));
		// Starting again the same day is the same mock.
		postJson(member, "/api/pro/trial/mock", "{}").andExpect(status().isOk());
		view(member, "jvm/m1", "mock").andExpect(status().isOk()).andExpect(jsonPath("$.trial").value(true));
		// Mock answers do not spend the answer trial.
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.trial.answers.used").value(0))
			.andExpect(jsonPath("$.trial.mock.used").value(1));
	}

	@Test
	void givenMockTrialUsedUp_thenProRequired() throws Exception {
		AppUser member = existingUser();
		jdbc.update("""
				insert into pro_trial_use (user_id, day, kind, item)
				values (?, (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'MOCK', 'other')
				""", member.id());
		postJson(member, "/api/pro/trial/mock", "{}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
	}

	@Test
	void givenGuest_thenNoTrial() throws Exception {
		mvc.perform(post("/api/pro/trial/mock").with(xsrf())).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/internal/pro/views").header("X-Content-Token", TOKEN)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\":\"jvm/g1\"}")).andExpect(status().isUnauthorized());
	}


	private ResultActions trial(AppUser user, String item, String access) throws Exception {
		return mvc.perform(post("/api/internal/pro/trials").header("X-Content-Token", TOKEN)
			.with(signedInAs(user))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"item\":\"" + item + "\"" + (access == null ? "" : ",\"access\":\"" + access + "\"") + "}"));
	}

	@Test
	void givenMember_whenGradingProSqlOrOpeningProLabs_thenTheyShareTheThreeCodeTrials_andRepeatsAreFree() throws Exception {
		AppUser member = existingUser();
		trial(member, "sql/duplicate-emails", "pro").andExpect(status().isOk())
			.andExpect(jsonPath("$.pro").value(false))
			.andExpect(jsonPath("$.remaining").value(2));
		trial(member, "sql/duplicate-emails", "pro").andExpect(status().isOk()).andExpect(jsonPath("$.remaining").value(2));
		trial(member, "lab/orm-va-jpa-phan-2", null).andExpect(jsonPath("$.remaining").value(1));
		trial(member, "lab/connection-pool-hikaricp", "pro").andExpect(jsonPath("$.remaining").value(0));
		trial(member, "sql/monthly-revenue-cte", "pro").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		trial(member, "lab/orm-va-jpa-phan-2", "pro").andExpect(status().isOk());
		assertThat(jdbc.queryForObject("select count(*) from pro_trial_use where user_id = ? and kind = 'CODE'",
				Integer.class, member.id())).isEqualTo(3);
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.trial.code.remaining").value(0));
	}

	@Test
	void givenProOnlyItem_thenMembersWithoutProAreRefusedWithoutSpendingATrial_andProPasses() throws Exception {
		AppUser member = existingUser();
		trial(member, "sql/order-id-gaps", "pro_only").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		assertThat(trialRows(member)).isZero();
		trial(proUser(), "sql/order-id-gaps", "pro_only").andExpect(status().isOk()).andExpect(jsonPath("$.pro").value(true));
		trial(proUser(), "lab/thiet-ke-url-shortener", "pro").andExpect(status().isOk())
			.andExpect(jsonPath("$.remaining").doesNotExist());
	}

	@Test
	void givenBadItemOrNoSession_thenRefused() throws Exception {
		trial(existingUser(), "question/jvm-x", "pro").andExpect(status().isBadRequest());
		mvc.perform(post("/api/internal/pro/trials").header("X-Content-Token", TOKEN)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"item\":\"sql/x\"}")).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/internal/pro/trials").with(signedInAs(existingUser()))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"item\":\"sql/x\"}")).andExpect(status().isForbidden());
	}

}
