package com.vinhnq.api.leveltest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.leveltest.application.LevelTestAdminService;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Admin level test page (11/12/2026): summary, per-topic results, the filtered attempts list and one attempt in full.
 * Rows are inserted straight into the tables; each test reads its own far-future week (summary, topics) or its own
 * members (list), so data of other tests never counts.
 */
class AdminLevelTestTest extends IntegrationTestSupport {

	private LocalDate week;

	@BeforeEach
	void pickWeek() {
		week = LocalDate.of(2090, 1, 1).plusDays(ThreadLocalRandom.current().nextInt(0, 30_000));
	}

	// --- summary --------------------------------------------------------------------------------------------

	@Test
	void givenAttemptsInARange_whenSummary_thenStartsFinishesLevelsRoundTwoAndConversion() throws Exception {
		AppUser m1 = existingUser();
		AppUser m2 = existingUser();
		AppUser m3 = existingUser();
		Instant day1 = at(week, 10);
		// m1: a free Junior, then a Pro Senior with every test passed; bought Pro 2 days after the first finish.
		attempt(m1, "free", "done", day1, 40, 40, "junior", null, null, null, true, "{}");
		attempt(m1, "pro", "done", day1.plus(Duration.ofDays(1)), 80, 80, "senior", 5, 5, 100, true, "{}");
		order(m1, "CONFIRMED", day1.plus(Duration.ofMinutes(20)).plus(Duration.ofDays(2)));
		// m2: a Pro Middle with 2/5 tests; bought 10 days later (too late to count).
		attempt(m2, "pro", "done", day1, 60, 60, "middle", 2, 5, 40, false, "{focus}");
		order(m2, "CONFIRMED", day1.plus(Duration.ofDays(10)));
		// m3: one still open in the range, one finished the day before (outside, and its first finish).
		attempt(m3, "free", "mcq", day1, null, null, null, null, null, null, false, "{}");
		attempt(m3, "free", "done", at(week.minusDays(1), 10), 90, 90, "senior", null, null, null, true, "{}");

		mvc.perform(get("/api/admin/level-test/summary").param("from", week.toString())
			.param("to", week.plusDays(6).toString())
			.with(signedInAs(admin())))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.started").value(4))
			.andExpect(jsonPath("$.finished").value(3))
			.andExpect(jsonPath("$.finishRate").value(75))
			.andExpect(jsonPath("$.members").value(3))
			.andExpect(jsonPath("$.averageScore").value(60.0))
			.andExpect(jsonPath("$.levels.junior").value(1))
			.andExpect(jsonPath("$.levels.middle").value(1))
			.andExpect(jsonPath("$.levels.senior").value(1))
			.andExpect(jsonPath("$.code.attempts").value(2))
			.andExpect(jsonPath("$.code.allPassed").value(1))
			.andExpect(jsonPath("$.code.passRate").value(50))
			.andExpect(jsonPath("$.code.averageScore").value(70.0))
			.andExpect(jsonPath("$.conversion.firstFinishers").value(2))
			.andExpect(jsonPath("$.conversion.buyers").value(1))
			.andExpect(jsonPath("$.conversion.rate").value(50));
	}

	@Test
	void givenAnEmptyRange_whenSummary_thenZerosAndNoAverage() throws Exception {
		mvc.perform(get("/api/admin/level-test/summary").param("from", week.toString())
			.param("to", week.toString())
			.with(signedInAs(admin())))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.started").value(0))
			.andExpect(jsonPath("$.finishRate").value(0))
			.andExpect(jsonPath("$.averageScore").value(nullValue()))
			.andExpect(jsonPath("$.conversion.rate").value(0));
		mvc.perform(get("/api/admin/level-test/summary").param("from", "11/12/2026").with(signedInAs(admin())))
			.andExpect(status().isBadRequest());
	}

	// --- topics ---------------------------------------------------------------------------------------------

	@Test
	void givenAnswersInARange_whenTopics_thenEveryTopicWeakestFirstAndOpenQuestionsNotCounted() throws Exception {
		AppUser member = existingUser();
		Instant start = at(week, 9);
		long id = attempt(member, "free", "done", start, 50, 50, "middle", null, null, null, true, "{}");
		item(id, 0, "java-core", "java", 1, 1, false, start, 4_000);
		item(id, 1, "java-core", "java", 2, 0, false, start, 8_000);
		item(id, 2, "java-core", "java", 2, 3, false, start, 6_000);
		item(id, 3, "jvm", "jvm", 3, 1, false, start, 10_000);
		item(id, 4, "concurrency", "concurrency", 0, 0, false, start, 5_000);
		item(id, 5, "concurrency", "concurrency", 0, null, true, start, 61_000);
		item(id, 6, "spring-boot", "spring", 0, null, false, start, null);

		String body = mvc.perform(get("/api/admin/level-test/topics").param("from", week.toString())
			.param("to", week.toString())
			.with(signedInAs(admin())))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(14)))
			.andExpect(jsonPath("$[0].topic").value("jvm"))
			.andExpect(jsonPath("$[0].percent").value(0))
			.andExpect(jsonPath("$[1].topic").value("java-core"))
			.andExpect(jsonPath("$[1].answers").value(3))
			.andExpect(jsonPath("$[1].correct").value(1))
			.andExpect(jsonPath("$[1].percent").value(33))
			.andExpect(jsonPath("$[1].averageMillis").value(6000))
			.andExpect(jsonPath("$[2].topic").value("concurrency"))
			.andExpect(jsonPath("$[2].answers").value(2))
			.andExpect(jsonPath("$[2].percent").value(50))
			.andExpect(jsonPath("$[2].averageMillis").value(5000))
			.andReturn()
			.getResponse()
			.getContentAsString();
		// The open spring-boot question does not count: no answers, listed with the never-asked topics.
		List<Integer> springAnswers = JsonPath.read(body, "$[?(@.topic == 'spring-boot')].answers");
		assertThat(springAnswers).containsExactly(0);
	}

	// --- attempts list --------------------------------------------------------------------------------------

	@Test
	void givenAMembersAttempts_whenFilteredAndPaged_thenMatchingRowsWithTheFilteredTotal() throws Exception {
		AppUser member = existingUser();
		String email = member.email();
		Instant start = at(week, 8);
		attempt(member, "pro", "done", start, 85, 82, "senior", 4, 4, 100, true, "{}");
		attempt(member, "free", "done", start.plus(Duration.ofDays(31)), 30, 30, "junior", null, null, null, false,
				"{focus,too_fast}");
		attempt(member, "free", "mcq", start.plus(Duration.ofDays(62)), null, null, null, null, null, null, false, "{}");
		AppUser admin = admin();

		mvc.perform(get("/api/admin/level-test/attempts").param("q", email.toUpperCase()).with(signedInAs(admin)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.total").value(3))
			.andExpect(jsonPath("$.items", hasSize(3)))
			.andExpect(jsonPath("$.items[0].status").value("mcq"))
			.andExpect(jsonPath("$.items[2].email").value(email))
			.andExpect(jsonPath("$.items[2].mcqScore").value(85))
			.andExpect(jsonPath("$.items[2].mcqLevel").value("senior"))
			.andExpect(jsonPath("$.items[2].codePassed").value(4))
			.andExpect(jsonPath("$.next").value(nullValue()));
		list(admin, email, "level", "senior").andExpect(jsonPath("$.total").value(1));
		list(admin, email, "verified", "no").andExpect(jsonPath("$.total").value(1))
			.andExpect(jsonPath("$.items[0].flags[1]").value("too_fast"));
		list(admin, email, "flagged", "true").andExpect(jsonPath("$.total").value(1));
		list(admin, email, "tier", "free").andExpect(jsonPath("$.total").value(2));
		list(admin, email, "status", "done").andExpect(jsonPath("$.total").value(2));
		mvc.perform(get("/api/admin/level-test/attempts").param("q", email)
			.param("from", week.toString())
			.param("to", week.toString())
			.with(signedInAs(admin))).andExpect(jsonPath("$.total").value(1));

		// Keyset: two then the last one; a page jump lands on the same row.
		String first = mvc.perform(get("/api/admin/level-test/attempts").param("q", email).param("size", "2")
			.with(signedInAs(admin)))
			.andExpect(jsonPath("$.items", hasSize(2)))
			.andExpect(jsonPath("$.total").value(3))
			.andReturn()
			.getResponse()
			.getContentAsString();
		String next = JsonPath.read(first, "$.next");
		assertThat(next).isNotNull();
		mvc.perform(get("/api/admin/level-test/attempts").param("q", email).param("size", "2").param("cursor", next)
			.with(signedInAs(admin)))
			.andExpect(jsonPath("$.items", hasSize(1)))
			.andExpect(jsonPath("$.items[0].level").value("senior"))
			.andExpect(jsonPath("$.next").value(nullValue()));
		mvc.perform(get("/api/admin/level-test/attempts").param("q", email).param("size", "2").param("page", "1")
			.with(signedInAs(admin)))
			.andExpect(jsonPath("$.items", hasSize(1)))
			.andExpect(jsonPath("$.items[0].level").value("senior"));

		list(admin, email, "level", "expert").andExpect(status().isBadRequest());
		list(admin, email, "verified", "maybe").andExpect(status().isBadRequest());
	}

	// --- one attempt ----------------------------------------------------------------------------------------

	@Test
	void givenAFinishedProAttempt_whenOpened_thenAnswersTimesTopicsCodeAndTimelineAndTheViewIsAudited()
			throws Exception {
		AppUser member = existingUser();
		Instant start = at(week, 14);
		long id = attempt(member, "pro", "done", start, 50, 59, "middle", 3, 4, 75, false, "{focus}");
		jdbc.update("""
				update level_test_attempt set code_problem = 'two-sum', code_source = 'class Main {}',
				    code_started_at = ?, focus_losses = 3, paste_attempts = 1, code_jobs = array[gen_random_uuid()]
				where id = ?""", Timestamp.from(start.plus(Duration.ofMinutes(21))), id);
		item(id, 0, "java-core", "java", 2, 2, false, start, 7_500);
		item(id, 1, "jvm", "jvm", 1, 3, false, start, 12_000);
		item(id, 2, "jvm", "jvm", 0, null, true, start, 61_000);
		AppUser admin = admin();

		mvc.perform(get("/api/admin/level-test/attempts/{id}", id).with(signedInAs(admin)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.attempt.email").value(member.email()))
			.andExpect(jsonPath("$.attempt.userId").value(member.id()))
			.andExpect(jsonPath("$.attempt.signals.focusLosses").value(3))
			.andExpect(jsonPath("$.attempt.flags[0]").value("focus"))
			.andExpect(jsonPath("$.lang").value("vi"))
			.andExpect(jsonPath("$.topics", hasSize(2)))
			.andExpect(jsonPath("$.topics[0].topic").value("java-core"))
			.andExpect(jsonPath("$.topics[0].percent").value(100))
			.andExpect(jsonPath("$.topics[1].topic").value("jvm"))
			.andExpect(jsonPath("$.topics[1].correct").value(0))
			.andExpect(jsonPath("$.topics[1].total").value(2))
			.andExpect(jsonPath("$.questions", hasSize(3)))
			.andExpect(jsonPath("$.questions[0].correct").value(true))
			.andExpect(jsonPath("$.questions[0].millis").value(7500))
			.andExpect(jsonPath("$.questions[1].answer").value(1))
			.andExpect(jsonPath("$.questions[1].pick").value(3))
			.andExpect(jsonPath("$.questions[1].correct").value(false))
			.andExpect(jsonPath("$.questions[2].timedOut").value(true))
			.andExpect(jsonPath("$.questions[2].pick").value(nullValue()))
			.andExpect(jsonPath("$.questions[0].options", hasSize(4)))
			.andExpect(jsonPath("$.code.problem").value("two-sum"))
			.andExpect(jsonPath("$.code.passed").value(3))
			.andExpect(jsonPath("$.code.total").value(4))
			.andExpect(jsonPath("$.code.submissions").value(1))
			.andExpect(jsonPath("$.code.source").value("class Main {}"))
			.andExpect(jsonPath("$.timeline[*].kind").value(org.hamcrest.Matchers.contains("started", "mcqFinished",
					"codeStarted", "finished")));
		assertThat(auditRows(LevelTestAdminService.AUDIT_ACTION, "level_test_attempt:" + id)).isEqualTo(1);

		mvc.perform(get("/api/admin/level-test/attempts/{id}", Long.MAX_VALUE).with(signedInAs(admin)))
			.andExpect(status().isNotFound());
	}

	// --- permission -----------------------------------------------------------------------------------------

	@Test
	void givenAMemberWithoutAnalyticsRead_whenCallingAnyAdminEndpoint_then403AndNothingAudited() throws Exception {
		AppUser member = existingUser();
		long id = attempt(member, "free", "done", at(week, 9), 50, 50, "middle", null, null, null, true, "{}");
		for (String path : List.of("/api/admin/level-test/summary", "/api/admin/level-test/topics",
				"/api/admin/level-test/attempts", "/api/admin/level-test/attempts/" + id)) {
			mvc.perform(get(path).with(signedInAs(member))).andExpect(status().isForbidden());
		}
		mvc.perform(get("/api/admin/level-test/summary")).andExpect(status().isUnauthorized());
		assertThat(auditRows(LevelTestAdminService.AUDIT_ACTION, "level_test_attempt:" + id)).isZero();
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private org.springframework.test.web.servlet.ResultActions list(AppUser admin, String email, String name,
			String value) throws Exception {
		return mvc.perform(get("/api/admin/level-test/attempts").param("q", email)
			.param(name, value)
			.with(signedInAs(admin)));
	}

	private AppUser admin() {
		return existingUser(SystemRole.ADMIN);
	}

	private static Instant at(LocalDate day, int hour) {
		return day.atTime(LocalTime.of(hour, 0)).atZone(LevelTestRules.ZONE).toInstant();
	}

	/** An attempt started at {@code start}; a finished one ends 20 minutes later. */
	private long attempt(AppUser user, String tier, String status, Instant start, Integer mcqScore, Integer score,
			String level, Integer codePassed, Integer codeTotal, Integer codeScore, boolean verified, String flags) {
		boolean done = status.equals("done");
		Instant end = start.plus(Duration.ofMinutes(20));
		return jdbc.queryForObject("""
				insert into level_test_attempt (public_id, user_id, lang, tier, status, total, started_at,
				    mcq_finished_at, mcq_correct, mcq_score, code_problem, code_passed, code_total, code_score,
				    finished_at, seconds, score, level, verified, flags)
				values (?, ?, 'vi', ?, ?, 20, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::text[])
				returning id""", Long.class, UUID.randomUUID().toString().replace("-", "").substring(0, 12), user.id(),
				tier, status, Timestamp.from(start), done ? Timestamp.from(start.plus(Duration.ofMinutes(15))) : null,
				mcqScore == null ? null : mcqScore / 5, mcqScore, codeTotal == null ? null : "problem",
				codePassed, codeTotal, codeScore, done ? Timestamp.from(end) : null, done ? 1200 : null, score,
				level, verified && done, flags);
	}

	/** A shown question; {@code pick} null = skipped or timed out; {@code millis} null = still open. */
	private void item(long attemptId, int position, String topic, String area, int answer, Integer pick,
			boolean timedOut, Instant servedAt, Integer millis) {
		jdbc.update("""
				insert into level_test_item (attempt_id, position, slug, topic, area, level, answer, options, served_at,
				    answered_at, pick, correct, timed_out)
				values (?, ?, ?, ?, ?, 'junior', ?, '{2,0,3,1}', ?, ?, ?, ?, ?)""", attemptId, position,
				"q-" + attemptId + "-" + position, topic, area, answer, Timestamp.from(servedAt),
				millis == null ? null : Timestamp.from(servedAt.plusMillis(millis)), pick,
				millis == null ? null : (Boolean) (pick != null && pick == answer), timedOut);
	}

	private void order(AppUser who, String status, Instant confirmedAt) {
		String alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
		StringBuilder code = new StringBuilder("SR");
		for (int i = 0; i < 5; i++) {
			code.append(alphabet.charAt(ThreadLocalRandom.current().nextInt(alphabet.length())));
		}
		jdbc.update("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, created_at,
				    expires_at, confirmed_at)
				values (?, ?, 'PRO_3M', 99000, 99000, 3, ?, ?, ?, ?)""", code.toString(), who.id(), status,
				Timestamp.from(confirmedAt.minusSeconds(600)), Timestamp.from(confirmedAt.plusSeconds(86_400)),
				Timestamp.from(confirmedAt));
	}

}
