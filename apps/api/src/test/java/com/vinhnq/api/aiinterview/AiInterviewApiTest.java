package com.vinhnq.api.aiinterview;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.aiinterview.application.GradingModel;
import com.vinhnq.api.aiinterview.domain.GradingPrompt;
import com.vinhnq.api.aiinterview.domain.ModelReply;
import com.vinhnq.api.aiinterview.domain.TokenUsage;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import com.jayway.jsonpath.JsonPath;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.ResultActions;

/**
 * AI mock interview through the real security chain and Postgres, with the Claude client stubbed (CI never calls the
 * API). Each test seeds its own topic, so questions of other tests never mix in.
 */
class AiInterviewApiTest extends IntegrationTestSupport {

	private static final String GOOD = """
			{"score": 8, "verdict": "pass", "covered": ["WAL"], "missing": ["undo log"], "mistakes": [],
			 "better_answer": "ACID là bốn lời hứa...", "follow_up": "Tắt fsync lúc commit thì sao?"}""";

	private static final TokenUsage USAGE = new TokenUsage(2_000, 1_500, 0, 1_000);

	@MockitoBean
	GradingModel model;

	private String topic;

	@BeforeEach
	void stubAndSeed() {
		when(model.configured()).thenReturn(true);
		when(model.grade(any(), anyString()))
			.thenReturn(new ModelReply(ModelReply.Outcome.OK, GOOD, USAGE, null, "claude-opus-5-5"));
		topic = "ai-" + UUID.randomUUID().toString().substring(0, 8);
		question(topic + "-free1", "junior", "free", null);
		question(topic + "-free2", "junior", "free", null);
		question(topic + "-free3", "mid", "free", null);
		question(topic + "-pro1", "junior", "pro", null);
		question(topic + "-pro2", "mid", "pro", null);
		question(topic + "-proonly", "senior", "pro_only", null);
		question(topic + "-hidden", "junior", "free", "hidden");
		question(topic + "-noref", "junior", "free", null);
		jdbc.update("delete from content_reference where slug = ?", topic + "-noref");
	}

	@AfterEach
	void resetGlobalAiState() {
		jdbc.update("delete from ai_call");
		jdbc.update("delete from ai_spend_month");
		jdbc.update("update ai_control set paused = false");
	}

	@Test
	void givenFlagOwnerOnly_whenMembersOrGuestsAsk_then404Or401AndTheMenuFlagIsOff() throws Exception {
		AppUser member = existingUser();
		AppUser owner = existingUser(SystemRole.OWNER);

		mvc.perform(get("/api/ai-interview/status").with(signedInAs(member))).andExpect(status().isNotFound());
		mvc.perform(start(member, null)).andExpect(status().isNotFound());
		mvc.perform(get("/api/ai-interview/status")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/me").with(signedInAs(member))).andExpect(jsonPath("$.features.aiInterview").value(false));
		mvc.perform(get("/api/me").with(signedInAs(owner))).andExpect(jsonPath("$.features.aiInterview").value(true));
		mvc.perform(get("/api/ai-interview/status").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.tier").value("MAX"))
			.andExpect(jsonPath("$.answersLimit").value(30));
		verify(model, never()).grade(any(), anyString());
	}

	@Test
	void givenAFreeMember_whenStarting_thenTwoFreeQuestionsWithAReferenceNeverHiddenOrPaid() throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser member = existingUser();

		for (int i = 0; i < 5; i++) {
			String body = mvc.perform(start(member, null))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.tier").value("FREE"))
				.andExpect(jsonPath("$.items.length()").value(2))
				.andReturn()
				.getResponse()
				.getContentAsString();
			List<String> slugs = JsonPath.read(body, "$.items[*].slug");
			assertThat(slugs).allMatch(s -> s.startsWith(topic + "-free"));
			assertThat(body).doesNotContain("Reference of");
		}
	}

	@Test
	void givenAFreeMember_whenAnswering_thenGradedWithTheReferenceAndTheAnswerWrappedThenQuotaAfterTwo()
			throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser member = existingUser();
		String id = sessionId(member);

		mvc.perform(get("/api/ai-interview/status").with(signedInAs(member)))
			.andExpect(jsonPath("$.answersUsed").value(0))
			.andExpect(jsonPath("$.answersLimit").value(2));
		answer(member, id, 0, "Atomicity: tất cả hoặc không.").andExpect(status().isOk())
			.andExpect(jsonPath("$.grade.score").value(8))
			.andExpect(jsonPath("$.grade.passed").value(true))
			.andExpect(jsonPath("$.grade.missing[0]").value("undo log"))
			.andExpect(jsonPath("$.grade.followUp").value("Tắt fsync lúc commit thì sao?"));
		ArgumentCaptor<GradingPrompt.Request> sent = ArgumentCaptor.forClass(GradingPrompt.Request.class);
		verify(model, atLeastOnce()).grade(sent.capture(), anyString());
		assertThat(sent.getValue().reference()).startsWith("Reference of " + topic);
		assertThat(GradingPrompt.user(sent.getValue())).contains("<candidate_answer>\nAtomicity");
		assertThat(sent.getValue().answer()).doesNotContain("@example.com");

		// The follow-up is shown, answering it needs Pro (nothing graded, nothing counted).
		followUp(member, id, 0, "fsync tắt thì có thể mất dữ liệu.").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		answer(member, id, 0, "again").andExpect(status().isConflict());

		freeRate(member);
		answer(member, id, 1, "Isolation là...").andExpect(status().isOk());
		mvc.perform(get("/api/ai-interview/status").with(signedInAs(member)))
			.andExpect(jsonPath("$.answersUsed").value(2));
		mvc.perform(start(member, null)).andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("ai_quota"));
		assertThat(jdbc.queryForObject("select count(*) from ai_call where user_id = ? and outcome = 'OK'",
				Integer.class, member.id())).isEqualTo(2);
	}

	@Test
	void givenTwoAnswersWithinFiveSeconds_whenSent_thenTheSecondIsRateLimited() throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser member = existingUser();
		String id = sessionId(member);

		answer(member, id, 0, "Một câu trả lời.").andExpect(status().isOk());
		answer(member, id, 1, "Câu thứ hai.").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("ai_rate_limited"));
	}

	@Test
	void givenAnAnswerStillBeingGraded_whenAnotherIsSent_thenItWaits_andOnlyOneCallRuns() throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser member = existingUser();
		String id = sessionId(member);
		ModelReply graded = model.grade(null, "");
		org.mockito.Mockito.clearInvocations(model);
		CountDownLatch started = new CountDownLatch(1);
		CountDownLatch finish = new CountDownLatch(1);
		doAnswer(i -> {
			started.countDown();
			assertThat(finish.await(30, TimeUnit.SECONDS)).isTrue();
			return graded;
		}).when(model).grade(any(), anyString());

		try (ExecutorService pool = Executors.newSingleThreadExecutor()) {
			Future<Integer> first = pool
				.submit(() -> answer(member, id, 0, "Một câu trả lời.").andReturn().getResponse().getStatus());
			assertThat(started.await(30, TimeUnit.SECONDS)).isTrue();
			try {
				// Longer than the minimum gap has passed, the first answer is still with the grader.
				jdbc.update("update ai_rate set last_at = last_at - interval '10 seconds' where user_id = ?", member.id());
				answer(member, id, 1, "Câu thứ hai.").andExpect(status().isTooManyRequests())
					.andExpect(jsonPath("$.error").value("ai_rate_limited"));
			}
			finally {
				finish.countDown();
			}
			assertThat(first.get(30, TimeUnit.SECONDS)).isEqualTo(200);
		}
		verify(model, org.mockito.Mockito.times(1)).grade(any(), anyString());
	}

	@Test
	void givenAGradingCallThatFails_whenTheGapHasPassed_thenTheMemberCanAnswerAgain() throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser member = existingUser();
		String id = sessionId(member);
		ModelReply graded = model.grade(null, "");
		when(model.grade(any(), anyString())).thenThrow(new IllegalStateException("boom")).thenReturn(graded);

		answer(member, id, 0, "Một câu trả lời.").andExpect(status().is5xxServerError());
		jdbc.update("update ai_rate set last_at = last_at - interval '6 seconds' where user_id = ?", member.id());

		answer(member, id, 0, "Một câu trả lời.").andExpect(status().isOk());
	}

	@Test
	void givenAPro_whenAnsweringAndTheFollowUp_thenFiveQuestionsFollowUpGradedAndBothCount() throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser pro = proUser();
		String body = mvc.perform(start(pro, null))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.tier").value("PRO"))
			.andExpect(jsonPath("$.items.length()").value(5))
			.andReturn()
			.getResponse()
			.getContentAsString();
		List<String> slugs = JsonPath.read(body, "$.items[*].slug");
		assertThat(slugs).doesNotContain(topic + "-hidden", topic + "-noref");
		String id = JsonPath.read(body, "$.id");

		answer(pro, id, 0, "WAL ghi trước.").andExpect(status().isOk());
		freeRate(pro);
		followUp(pro, id, 0, "Có thể mất 1 giây giao dịch.").andExpect(status().isOk())
			.andExpect(jsonPath("$.followGrade.score").value(8))
			.andExpect(jsonPath("$.followGrade.followUp").doesNotExist());
		freeRate(pro);
		followUp(pro, id, 0, "lần hai").andExpect(status().isConflict());
		mvc.perform(get("/api/ai-interview/status").with(signedInAs(pro)))
			.andExpect(jsonPath("$.answersUsed").value(2))
			.andExpect(jsonPath("$.answersLimit").value(10));

		// Quota: 10 graded answers a day.
		for (int i = 0; i < 8; i++) {
			jdbc.update("""
					insert into ai_call (user_id, model, kind, outcome, local_day, local_month)
					values (?, 'm', 'ANSWER', 'OK', (now() at time zone 'Asia/Ho_Chi_Minh')::date,
					        date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh')::date)""", pro.id());
		}
		freeRate(pro);
		answer(pro, id, 1, "Hết lượt.").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("ai_quota"));
	}

	@Test
	void givenTheModelRefuses_whenAnswering_then422CostRecordedNoQuotaUsedAndTheQuestionStaysOpen() throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser member = existingUser();
		String id = sessionId(member);
		when(model.grade(any(), anyString()))
			.thenReturn(new ModelReply(ModelReply.Outcome.REFUSED, null, new TokenUsage(500, 0, 0, 0), "bio", "m"));

		answer(member, id, 0, "Một câu trả lời.").andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("ai_refused"));

		assertThat(jdbc.queryForObject("select outcome || ':' || cost_usd from ai_call where user_id = ?",
				String.class, member.id())).isEqualTo("REFUSED:0.002000");
		assertThat(jdbc.queryForObject("select refusals from ai_spend_month", Integer.class)).isEqualTo(1);
		mvc.perform(get("/api/ai-interview/status").with(signedInAs(member)))
			.andExpect(jsonPath("$.answersUsed").value(0));

		// API failure and an unusable reply count nothing either; then a good reply grades the same question.
		freeRate(member);
		when(model.grade(any(), anyString())).thenReturn(ModelReply.failed("m"));
		answer(member, id, 0, "Một câu trả lời.").andExpect(status().isBadGateway());
		freeRate(member);
		when(model.grade(any(), anyString()))
			.thenReturn(new ModelReply(ModelReply.Outcome.OK, "{not json", USAGE, null, "m"));
		answer(member, id, 0, "Một câu trả lời.").andExpect(status().isBadGateway());
		freeRate(member);
		when(model.grade(any(), anyString()))
			.thenReturn(new ModelReply(ModelReply.Outcome.OK, GOOD, USAGE, null, "m"));
		answer(member, id, 0, "Một câu trả lời.").andExpect(status().isOk());
		mvc.perform(get("/api/ai-interview/status").with(signedInAs(member)))
			.andExpect(jsonPath("$.answersUsed").value(1));
	}

	@Test
	void givenTheMonthlyOrDailyBudgetReached_whenStartingOrAnswering_then503PausedAndNoCall() throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser member = existingUser();
		String id = sessionId(member);
		jdbc.update("""
				insert into ai_spend_month (month, cost_usd, calls)
				values (date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh')::date, 95, 1)""");

		mvc.perform(get("/api/ai-interview/status").with(signedInAs(member))).andExpect(jsonPath("$.paused").value(true));
		mvc.perform(start(member, null)).andExpect(status().isServiceUnavailable())
			.andExpect(jsonPath("$.error").value("ai_paused"));
		answer(member, id, 0, "x y").andExpect(status().isServiceUnavailable());

		jdbc.update("delete from ai_spend_month");
		jdbc.update("""
				insert into ai_call (user_id, model, kind, outcome, cost_usd, local_day, local_month)
				values (null, 'm', 'ANSWER', 'OK', 8, (now() at time zone 'Asia/Ho_Chi_Minh')::date,
				        date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh')::date)""");
		answer(member, id, 0, "x y").andExpect(status().isServiceUnavailable())
			.andExpect(jsonPath("$.error").value("ai_paused"));
		verify(model, never()).grade(any(), anyString());
	}

	@Test
	void givenNoApiKey_whenStarting_then503NotConfigured() throws Exception {
		setFlag("ai_interview", "MEMBER");
		when(model.configured()).thenReturn(false);

		mvc.perform(start(existingUser(), null)).andExpect(status().isServiceUnavailable())
			.andExpect(jsonPath("$.error").value("ai_not_configured"));
	}

	@Test
	void givenAdmins_whenTheyReadSpendAndPause_thenAnalyticsReadSeesItOnlyTheOwnerPausesAndGradingStops()
			throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser member = existingUser();
		String id = sessionId(member);
		answer(member, id, 0, "Một câu trả lời.").andExpect(status().isOk());

		mvc.perform(get("/api/admin/ai-interview/spend").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.calls").value(1))
			.andExpect(jsonPath("$.costUsd").value(0.0382))
			.andExpect(jsonPath("$.capUsd").value(95))
			.andExpect(jsonPath("$.dailyCapUsd").value(8))
			.andExpect(jsonPath("$.topUsers[0].userId").value(member.id()))
			.andExpect(jsonPath("$.paused").value(false));
		mvc.perform(get("/api/admin/ai-interview/spend").with(signedInAs(member))).andExpect(status().isForbidden());
		mvc.perform(put("/api/admin/ai-interview/paused").with(signedInAs(member))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"paused\":true}")).andExpect(status().isForbidden());

		mvc.perform(put("/api/admin/ai-interview/paused").with(signedInAs(owner))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"paused\":true}")).andExpect(status().isOk()).andExpect(jsonPath("$.paused").value(true));
		assertThat(auditRows("ai.pause", "feature:ai_interview")).isPositive();
		freeRate(member);
		answer(member, id, 1, "Câu hai.").andExpect(status().isServiceUnavailable())
			.andExpect(jsonPath("$.error").value("ai_paused"));
		// History stays readable while paused; the member can delete a session.
		mvc.perform(get("/api/ai-interview/sessions").with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].answered").value(1));
		mvc.perform(delete("/api/ai-interview/sessions/" + id).with(signedInAs(member)).with(xsrf()))
			.andExpect(status().isNoContent());
		mvc.perform(get("/api/ai-interview/sessions/" + id).with(signedInAs(member))).andExpect(status().isNotFound());
	}

	// --- "Thử AI chấm câu này" (question page) ------------------------------------------------------------------

	@Test
	void givenAFreeMember_whenGradingAFreeQuestionFromItsPage_thenGradedAsAFinishedOneQuestionSessionAndCounted()
			throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser member = existingUser();

		gradeQuestion(member, topic + "-free1", "Atomicity: tất cả hoặc không.").andExpect(status().isOk())
			.andExpect(jsonPath("$.items.length()").value(1))
			.andExpect(jsonPath("$.items[0].slug").value(topic + "-free1"))
			.andExpect(jsonPath("$.items[0].grade.score").value(8))
			.andExpect(jsonPath("$.items[0].grade.followUp").value("Tắt fsync lúc commit thì sao?"))
			.andExpect(jsonPath("$.topic").value(topic))
			.andExpect(jsonPath("$.level").value("junior"))
			.andExpect(jsonPath("$.tier").value("FREE"))
			.andExpect(jsonPath("$.finishedAt").exists());
		ArgumentCaptor<GradingPrompt.Request> sent = ArgumentCaptor.forClass(GradingPrompt.Request.class);
		verify(model).grade(sent.capture(), anyString());
		assertThat(sent.getValue().reference()).isEqualTo("Reference of " + topic + "-free1");

		mvc.perform(get("/api/ai-interview/status").with(signedInAs(member)))
			.andExpect(jsonPath("$.answersUsed").value(1));
		mvc.perform(get("/api/ai-interview/sessions").with(signedInAs(member)))
			.andExpect(jsonPath("$.length()").value(1))
			.andExpect(jsonPath("$[0].questions").value(1))
			.andExpect(jsonPath("$[0].answered").value(1));
		assertThat(jdbc.queryForObject("select count(*) from ai_call where user_id = ? and outcome = 'OK'",
				Integer.class, member.id())).isEqualTo(1);
	}

	@Test
	void givenAFreeMember_whenGradingAProOrProOnlyQuestion_then403ProRequiredNothingSentOrCreatedButAProMayGradeIt()
			throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser member = existingUser();

		gradeQuestion(member, topic + "-pro1", "Một câu trả lời.").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		gradeQuestion(member, topic + "-proonly", "Một câu trả lời.").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		verify(model, never()).grade(any(), anyString());
		assertThat(sessionsOf(member)).isZero();

		AppUser pro = proUser();
		gradeQuestion(pro, topic + "-proonly", "Một câu trả lời.").andExpect(status().isOk())
			.andExpect(jsonPath("$.tier").value("PRO"));
	}

	@Test
	void givenAMaxQuestion_whenGradedByProWithoutMax_then403MaxRequiredNothingSent_butMaxOrEarlyPaidProMayGradeIt()
			throws Exception {
		setFlag("ai_interview", "MEMBER");
		question(topic + "-max", "senior", "max", null);

		AppUser member = existingUser();
		gradeQuestion(member, topic + "-max", "Một câu trả lời.").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		AppUser pro = proUser();
		gradeQuestion(pro, topic + "-max", "Một câu trả lời.").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("max_required"));
		// A session of the topic for that Pro never picks the Max-only question.
		mvc.perform(start(pro, "senior")).andExpect(status().isOk());
		assertThat(jdbc.queryForList("select i.slug from ai_interview_item i join ai_interview_session s on s.id = i.session_id"
				+ " where s.user_id = ?", String.class, pro.id())).doesNotContain(topic + "-max").isNotEmpty();
		verify(model, never()).grade(any(), anyString());

		AppUser earlyPaid = existingUser();
		java.sql.Timestamp ordered = java.sql.Timestamp
			.from(com.vinhnq.api.pro.domain.MaxQuestions.EARLY_BUYER_CUTOFF.minusSeconds(86_400));
		long order = jdbc.queryForObject("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, created_at,
				                           expires_at, confirmed_at)
				values (?, ?, 'PRO_1M', 39000, 39000, 1, 'CONFIRMED', ?, ?, ?) returning id""", Long.class,
				com.vinhnq.api.pro.domain.MemoCode.generate(new java.security.SecureRandom()), earlyPaid.id(), ordered, ordered,
				ordered);
		jdbc.update("insert into entitlement (user_id, source, note, order_id) values (?, 'PAYMENT', 'test', ?)",
				earlyPaid.id(), order);
		gradeQuestion(earlyPaid, topic + "-max", "Một câu trả lời.").andExpect(status().isOk());
		AppUser max = existingUser();
		jdbc.update("insert into entitlement (user_id, source, note, plan, expires_at) values (?, 'MANUAL', 'test', 'MAX', ?)",
				max.id(), java.sql.Timestamp.from(java.time.Instant.now().plusSeconds(86_400)));
		freeRate(max);
		gradeQuestion(max, topic + "-max", "Một câu trả lời.").andExpect(status().isOk())
			.andExpect(jsonPath("$.tier").value("MAX"));
	}

	@Test
	void givenHiddenUnknownOrUnreferencedQuestions_whenGraded_then404WithoutACallOrASession() throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser member = existingUser();

		gradeQuestion(member, topic + "-hidden", "Một câu trả lời.").andExpect(status().isNotFound());
		gradeQuestion(member, topic + "-nope", "Một câu trả lời.").andExpect(status().isNotFound());
		gradeQuestion(member, topic + "-noref", "Một câu trả lời.").andExpect(status().isNotFound());
		gradeQuestion(member, topic + "-free1", " ").andExpect(status().isBadRequest());
		verify(model, never()).grade(any(), anyString());
		assertThat(sessionsOf(member)).isZero();
	}

	@Test
	void givenTheModelRefuses_whenGradingFromTheQuestionPage_then422NoQuotaUsedAndTheRetryReusesTheSameSession()
			throws Exception {
		setFlag("ai_interview", "MEMBER");
		AppUser member = existingUser();
		when(model.grade(any(), anyString()))
			.thenReturn(new ModelReply(ModelReply.Outcome.REFUSED, null, new TokenUsage(500, 0, 0, 0), "bio", "m"));

		gradeQuestion(member, topic + "-free1", "Một câu trả lời.").andExpect(status().isUnprocessableEntity())
			.andExpect(jsonPath("$.error").value("ai_refused"));
		mvc.perform(get("/api/ai-interview/status").with(signedInAs(member)))
			.andExpect(jsonPath("$.answersUsed").value(0));

		freeRate(member);
		when(model.grade(any(), anyString()))
			.thenReturn(new ModelReply(ModelReply.Outcome.OK, GOOD, USAGE, null, "m"));
		gradeQuestion(member, topic + "-free1", "Một câu trả lời.").andExpect(status().isOk());
		assertThat(sessionsOf(member)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from ai_call where user_id = ?", Integer.class, member.id()))
			.isEqualTo(2);
	}

	@Test
	void givenQuotaUsedPausedFlagOffOrAGuest_whenGradingFromTheQuestionPage_thenRefusedWithoutACall()
			throws Exception {
		AppUser member = existingUser();
		gradeQuestion(member, topic + "-free1", "Một câu trả lời.").andExpect(status().isNotFound());
		mvc.perform(post("/api/ai-interview/questions/" + topic + "-free1/answer").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"lang\":\"vi\",\"answer\":\"x y\"}")).andExpect(status().isUnauthorized());

		setFlag("ai_interview", "MEMBER");
		for (int i = 0; i < 2; i++) {
			jdbc.update("""
					insert into ai_call (user_id, model, kind, outcome, local_day, local_month)
					values (?, 'm', 'ANSWER', 'OK', (now() at time zone 'Asia/Ho_Chi_Minh')::date,
					        date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh')::date)""", member.id());
		}
		gradeQuestion(member, topic + "-free1", "Một câu trả lời.").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("ai_quota"));

		AppUser other = existingUser();
		jdbc.update("update ai_control set paused = true");
		gradeQuestion(other, topic + "-free1", "Một câu trả lời.").andExpect(status().isServiceUnavailable())
			.andExpect(jsonPath("$.error").value("ai_paused"));
		verify(model, never()).grade(any(), anyString());
		assertThat(sessionsOf(member) + sessionsOf(other)).isZero();
	}

	@Test
	void givenTheWebPushesReferences_whenHashesAsked_thenOnlyChangedOnesAreWritten() throws Exception {
		String slug = topic + "-pushed";
		String push = "{\"items\":[{\"slug\":\"" + slug + "\",\"lang\":\"vi\",\"hash\":\"h1\",\"body\":\"Thẻ chốt\"}]}";

		mvc.perform(put("/api/internal/content/references").header("X-Content-Token", "test-content-token")
			.contentType(MediaType.APPLICATION_JSON)
			.content(push)).andExpect(status().isOk()).andExpect(jsonPath("$.written").value(1));
		mvc.perform(put("/api/internal/content/references").header("X-Content-Token", "test-content-token")
			.contentType(MediaType.APPLICATION_JSON)
			.content(push)).andExpect(status().isOk()).andExpect(jsonPath("$.written").value(0));
		mvc.perform(get("/api/internal/content/references").header("X-Content-Token", "test-content-token"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$['" + slug + ":vi']").value("h1"));
		mvc.perform(get("/api/internal/content/references")).andExpect(status().is4xxClientError());
	}

	// --- helpers -----------------------------------------------------------------------------------------------

	private void question(String slug, String level, String access, String status) {
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_status, fm_access, level)
				values ('question', ?, ?, ?, ?, ?, 'epoch', ?, ?, ?, ?)""", slug, "Câu " + slug, "Question " + slug,
				topic, topic, slug, status, access, level);
		jdbc.update("insert into content_reference (slug, lang, hash, body) values (?, 'vi', 'h', ?)", slug,
				"Reference of " + slug);
	}

	private AppUser proUser() {
		AppUser user = existingUser();
		jdbc.update("insert into entitlement (user_id, source, note) values (?, 'MANUAL', 'test')", user.id());
		return user;
	}

	private org.springframework.test.web.servlet.RequestBuilder start(AppUser user, String level) {
		return post("/api/ai-interview/sessions").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"lang\":\"vi\",\"topic\":\"" + topic + "\"" + (level == null ? "" : ",\"level\":\"" + level + "\"")
					+ "}");
	}

	private String sessionId(AppUser user) throws Exception {
		String body = mvc.perform(start(user, null)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
		return JsonPath.read(body, "$.id");
	}

	private ResultActions answer(AppUser user, String id, int position, String text) throws Exception {
		return mvc.perform(post("/api/ai-interview/sessions/" + id + "/items/" + position + "/answer")
			.with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"answer\":\"" + text + "\"}"));
	}

	private ResultActions followUp(AppUser user, String id, int position, String text) throws Exception {
		return mvc.perform(post("/api/ai-interview/sessions/" + id + "/items/" + position + "/follow-up")
			.with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"answer\":\"" + text + "\"}"));
	}

	private ResultActions gradeQuestion(AppUser user, String slug, String text) throws Exception {
		return mvc.perform(post("/api/ai-interview/questions/" + slug + "/answer").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"lang\":\"vi\",\"answer\":\"" + text + "\"}"));
	}

	private int sessionsOf(AppUser user) {
		return jdbc.queryForObject("select count(*) from ai_interview_session where user_id = ?", Integer.class,
				user.id());
	}

	/** Lets the next call through the 5 s spacing (as if 5 s had passed). */
	private void freeRate(AppUser user) {
		jdbc.update("update ai_rate set last_at = 'epoch' where user_id = ?", user.id());
	}

}
