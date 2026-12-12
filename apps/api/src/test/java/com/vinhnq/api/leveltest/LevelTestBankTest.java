package com.vinhnq.api.leveltest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.leveltest.application.LevelTestBankService;
import com.vinhnq.api.leveltest.application.LevelTestService;
import com.vinhnq.api.leveltest.domain.LevelTest.Attempt;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Level test question bank (Đề thi tab, 12/12/2026): stats per question over a range, discrimination and labels, the
 * on / off switch (audited, content.manage), and the exam builder skipping disabled questions. Each test seeds its own
 * questions (slug prefix) and reads its own far-future week, so other tests' attempts never count.
 */
class LevelTestBankTest extends IntegrationTestSupport {

	@Autowired
	LevelTestService levelTests;

	private String prefix;

	private LocalDate week;

	@BeforeEach
	void seed() {
		prefix = "ltb-" + UUID.randomUUID().toString().substring(0, 8) + "-";
		week = LocalDate.of(2090, 1, 1).plusDays(ThreadLocalRandom.current().nextInt(0, 30_000));
	}

	// --- stats ----------------------------------------------------------------------------------------------

	/**
	 * Given 12 attempts in a week (round-1 scores 5..60, so the bottom quarter is the 3 lowest and the top the 3 highest)
	 * and five questions: "disc" right only from the middle up, "flat" right as often at the top as at the bottom, "easy"
	 * always right, "hard" once right and twice timed out, "new" never asked; when the bank is read for that week, then
	 * each has its share right, time, time-out rate, discrimination and label, most problematic first.
	 */
	@Test
	void givenSeededAttempts_whenBankRead_thenStatsDiscriminationLabelsAndProblemsFirst() throws Exception {
		for (String name : List.of("disc", "flat", "easy", "hard", "new")) {
			question("jvm", name, "mid", 0);
		}
		AppUser member = existingUser();
		for (int k = 0; k < 12; k++) {
			Instant start = at(week, 8).plus(Duration.ofMinutes(30L * k));
			long id = attempt(member, start, 5 * (k + 1));
			boolean top = k >= 9;
			boolean bottom = k < 3;
			// disc: wrong in the bottom quarter, right in the top, right for 3 of the 6 in the middle → 6/12, D = 1.0
			item(id, 0, "disc", top || (!bottom && k % 2 == 0) ? 0 : 1, false, start, 10_000);
			// flat: 2 of 3 right at the top and at the bottom, 2 of 6 in the middle → 6/12, D = 0
			item(id, 1, "flat", k == 0 || k == 1 || k == 9 || k == 10 || k == 4 || k == 5 ? 0 : 2, false, start, 20_000);
			item(id, 2, "easy", 0, false, start, 4_000);
			// hard: right once (k = 11), timed out twice (k = 0, 1), wrong otherwise
			item(id, 3, "hard", k == 11 ? Integer.valueOf(0) : k < 2 ? null : Integer.valueOf(3), k < 2, start, k < 2 ? 61_000 : 30_000);
		}

		bank(admin(), "q", prefix).andExpect(status().isOk())
			.andExpect(jsonPath("$.total").value(5))
			.andExpect(jsonPath("$.items[*].slug").value(contains(prefix + "hard", prefix + "flat", prefix + "easy",
					prefix + "disc", prefix + "new")))
			.andExpect(jsonPath("$.items[0].flag").value("too_hard"))
			.andExpect(jsonPath("$.items[0].asked").value(12))
			.andExpect(jsonPath("$.items[0].correctPercent").value(8))
			.andExpect(jsonPath("$.items[0].timeoutPercent").value(17))
			.andExpect(jsonPath("$.items[0].averageMillis").value(30_000))
			.andExpect(jsonPath("$.items[1].flag").value("no_discrimination"))
			.andExpect(jsonPath("$.items[1].correctPercent").value(50))
			.andExpect(jsonPath("$.items[1].discrimination").value(0.0))
			.andExpect(jsonPath("$.items[2].flag").value("too_easy"))
			.andExpect(jsonPath("$.items[2].correctPercent").value(100))
			.andExpect(jsonPath("$.items[2].averageMillis").value(4_000))
			.andExpect(jsonPath("$.items[3].flag").value("ok"))
			.andExpect(jsonPath("$.items[3].discrimination").value(1.0))
			.andExpect(jsonPath("$.items[3].correctPercent").value(50))
			.andExpect(jsonPath("$.items[3].area").value("jvm"))
			.andExpect(jsonPath("$.items[3].enabled").value(true))
			.andExpect(jsonPath("$.items[4].flag").value("no_data"))
			.andExpect(jsonPath("$.items[4].asked").value(0))
			.andExpect(jsonPath("$.items[4].correctPercent").value(nullValue()))
			.andExpect(jsonPath("$.buckets", hasSize(20)))
			.andExpect(jsonPath("$.thresholds.tooEasyPercent").value(90))
			.andExpect(jsonPath("$.thresholds.tooHardPercent").value(20))
			.andExpect(jsonPath("$.thresholds.lowDiscrimination").value(0.1));

		// Filters and sorts: problems only, sort by share right (lowest first, never asked last), paging.
		mvc.perform(get("/api/admin/level-test/bank").param("q", prefix)
			.param("flag", "problem")
			.param("from", week.toString())
			.param("to", week.toString())
			.with(signedInAs(admin())))
			.andExpect(jsonPath("$.total").value(3));
		mvc.perform(get("/api/admin/level-test/bank").param("q", prefix)
			.param("sort", "correct")
			.param("size", "2")
			.param("page", "2")
			.param("from", week.toString())
			.param("to", week.toString())
			.with(signedInAs(admin())))
			.andExpect(jsonPath("$.total").value(5))
			.andExpect(jsonPath("$.items[*].slug").value(contains(prefix + "new")));
		// Another week: nothing asked yet.
		mvc.perform(get("/api/admin/level-test/bank").param("q", prefix)
			.param("from", week.plusDays(7).toString())
			.param("to", week.plusDays(7).toString())
			.with(signedInAs(admin())))
			.andExpect(jsonPath("$.items[*].asked").value(contains(0, 0, 0, 0, 0)));
		mvc.perform(get("/api/admin/level-test/bank").param("flag", "weird").with(signedInAs(admin())))
			.andExpect(status().isBadRequest());

		// Detail: picks per original option, timed out, latest answers newest first.
		mvc.perform(get("/api/admin/level-test/bank/questions/{slug}", prefix + "hard").param("from", week.toString())
			.param("to", week.toString())
			.with(signedInAs(admin())))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.question.slug").value(prefix + "hard"))
			.andExpect(jsonPath("$.answer").value(0))
			.andExpect(jsonPath("$.picks").value(contains(1, 0, 0, 9)))
			.andExpect(jsonPath("$.timedOut").value(2))
			.andExpect(jsonPath("$.skipped").value(0))
			.andExpect(jsonPath("$.recent", hasSize(10)))
			.andExpect(jsonPath("$.recent[0].mcqScore").value(60))
			.andExpect(jsonPath("$.recent[0].correct").value(true))
			.andExpect(jsonPath("$.recent[0].email").value(member.email()))
			.andExpect(jsonPath("$.toggle").value(nullValue()));
		mvc.perform(get("/api/admin/level-test/bank/questions/{slug}", prefix + "nope").with(signedInAs(admin())))
			.andExpect(status().isNotFound());
	}

	// --- on / off -------------------------------------------------------------------------------------------

	@Test
	void givenAdmin_whenQuestionTurnedOffWithANoteThenOn_thenStoredFilteredAndEachChangeAudited() throws Exception {
		question("jvm", "amb", "senior", 1);
		String slug = prefix + "amb";
		AppUser admin = admin();

		toggle(admin, slug, "{\"enabled\":false,\"note\":\"  hai đáp án đúng  \"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.question.enabled").value(false))
			.andExpect(jsonPath("$.question.note").value("hai đáp án đúng"))
			.andExpect(jsonPath("$.toggle.updatedBy").value(admin.id()))
			.andExpect(jsonPath("$.toggle.updatedByEmail").value(admin.email()));
		bank(admin, "q", prefix).andExpect(jsonPath("$.items[0].enabled").value(false));
		mvc.perform(get("/api/admin/level-test/bank").param("q", prefix)
			.param("status", "enabled")
			.with(signedInAs(admin)))
			.andExpect(jsonPath("$.total").value(0));
		mvc.perform(get("/api/admin/level-test/bank").param("q", prefix)
			.param("status", "disabled")
			.with(signedInAs(admin)))
			.andExpect(jsonPath("$.total").value(1));

		toggle(admin, slug, "{\"enabled\":true}").andExpect(jsonPath("$.question.enabled").value(true))
			.andExpect(jsonPath("$.question.note").value(nullValue()));
		assertThat(auditRows(LevelTestBankService.QUESTION_AUDIT, "level_test_question:" + slug)).isEqualTo(2);

		toggle(admin, prefix + "missing", "{\"enabled\":false}").andExpect(status().isNotFound());
		toggle(admin, slug, "{\"note\":\"no flag\"}").andExpect(status().isBadRequest());
		toggle(admin, slug, "{\"enabled\":false,\"note\":\"" + "x".repeat(501) + "\"}")
			.andExpect(status().isBadRequest());
		assertThat(auditRows(LevelTestBankService.QUESTION_AUDIT, "level_test_question:" + slug)).isEqualTo(2);
	}

	@Test
	void givenAMemberWithoutAdminPermissions_whenReadingOrToggling_then403AndNothingChanged() throws Exception {
		question("jvm", "perm", "junior", 0);
		String slug = prefix + "perm";
		AppUser member = existingUser();

		for (String path : List.of("/api/admin/level-test/bank", "/api/admin/level-test/bank/questions/" + slug,
				"/api/admin/level-test/bank/problems")) {
			mvc.perform(get(path).with(signedInAs(member))).andExpect(status().isForbidden());
		}
		toggle(member, slug, "{\"enabled\":false}").andExpect(status().isForbidden());
		mvc.perform(put("/api/admin/level-test/bank/problems/{slug}", "two-sum").with(signedInAs(member))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"enabled\":false}"))
			.andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/level-test/bank")).andExpect(status().isUnauthorized());

		assertThat(jdbc.queryForObject("select count(*) from level_test_override where slug = ?", Integer.class, slug))
			.isZero();
		assertThat(auditRows(LevelTestBankService.QUESTION_AUDIT, "level_test_question:" + slug)).isZero();
	}

	@Test
	void givenWritingProblems_whenOneTurnedOff_thenListedDisabledPerDifficultyCountAndAudited() throws Exception {
		AppUser admin = admin();
		String body = mvc.perform(get("/api/admin/level-test/bank/problems").with(signedInAs(admin)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.difficulties[*].difficulty").value(contains("easy", "medium", "hard")))
			.andReturn()
			.getResponse()
			.getContentAsString();
		List<String> slugs = JsonPath.read(body, "$.items[*].slug");
		assertThat(slugs).isNotEmpty();
		String slug = slugs.getFirst();
		try {
			mvc.perform(put("/api/admin/level-test/bank/problems/{slug}", slug).with(signedInAs(admin))
				.with(xsrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"enabled\":false,\"note\":\"đề lỗi test\"}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.items[?(@.slug == '" + slug + "')].enabled").value(contains(false)))
				.andExpect(jsonPath("$.items[?(@.slug == '" + slug + "')].note").value(contains("đề lỗi test")));
			assertThat(auditRows(LevelTestBankService.PROBLEM_AUDIT, "level_test_problem:" + slug)).isEqualTo(1);
			mvc.perform(put("/api/admin/level-test/bank/problems/{slug}", "no-such-problem").with(signedInAs(admin))
				.with(xsrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"enabled\":false}"))
				.andExpect(status().isNotFound());
		}
		finally {
			jdbc.update("delete from level_test_override where kind = 'problem' and slug = ?", slug);
		}
	}

	// --- exam builder ---------------------------------------------------------------------------------------

	/**
	 * Given every JVM junior question turned off (the plan takes one per exam from that slot), when a member starts, then
	 * none of them is drawn and the slot falls back to another JVM level: still 20 questions, 3 of them JVM.
	 */
	@Test
	void givenAShortSlotBecauseOfDisabledQuestions_whenStarted_thenNeverDrawnAndTheSlotFallsBack() {
		for (LevelTestArea area : LevelTestArea.values()) {
			for (String level : List.of("junior", "mid", "senior")) {
				for (int i = 0; i < 3; i++) {
					question(area.topics().getFirst(), area.key() + "-" + level + "-" + i, level, i % 4);
				}
			}
		}
		List<String> off = jdbc.queryForList("""
				select slug from content_item
				where content_type = 'question' and group_key = 'jvm' and level = 'junior' and quiz_answer is not null""",
				String.class);
		assertThat(off).isNotEmpty();
		AppUser admin = admin();
		try {
			for (String slug : off) {
				jdbc.update("""
						insert into level_test_override (kind, slug, enabled, updated_by, updated_at)
						values ('question', ?, false, ?, now()) on conflict (kind, slug) do update set enabled = false""",
						slug, admin.id());
			}
			Set<String> disabled = new HashSet<>(off);
			for (int run = 0; run < 3; run++) {
				Attempt attempt = levelTests.start(existingUser().id(), "vi", Instant.now().truncatedTo(ChronoUnit.SECONDS));
				assertThat(attempt.items()).hasSize(LevelTestRules.QUESTIONS);
				assertThat(attempt.items()).extracting(Item::slug).doesNotContainAnyElementsOf(disabled);
				List<Item> jvm = attempt.items().stream().filter(i -> i.area() == LevelTestArea.JVM).toList();
				assertThat(jvm).hasSize(3).noneMatch(i -> i.level().equals("junior"));
			}
		}
		finally {
			jdbc.update("delete from level_test_override where kind = 'question' and slug = any(?)",
					(Object) off.toArray(String[]::new));
		}
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private ResultActions bank(AppUser who, String name, String value) throws Exception {
		return mvc.perform(get("/api/admin/level-test/bank").param(name, value)
			.param("from", week.toString())
			.param("to", week.toString())
			.with(signedInAs(who)));
	}

	private ResultActions toggle(AppUser who, String slug, String json) throws Exception {
		return mvc.perform(put("/api/admin/level-test/bank/questions/{slug}", slug).with(signedInAs(who))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private AppUser admin() {
		return existingUser(SystemRole.ADMIN);
	}

	private static Instant at(LocalDate day, int hour) {
		return day.atTime(LocalTime.of(hour, 0)).atZone(LevelTestRules.ZONE).toInstant();
	}

	private void question(String topic, String name, String level, int answer) {
		String slug = prefix + name;
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_access, level, quiz_answer)
				values ('question', ?, ?, ?, ?, ?, 'epoch', ?, 'free', ?, ?)""", slug, "Câu " + name, "Question " + name,
				topic, topic, slug, level, answer);
	}

	/** A finished free attempt (round 1 only) with this round-1 score. */
	private long attempt(AppUser user, Instant start, int mcqScore) {
		return jdbc.queryForObject("""
				insert into level_test_attempt (public_id, user_id, lang, tier, status, total, started_at,
				    mcq_finished_at, mcq_correct, mcq_score, finished_at, seconds, score, level, verified)
				values (?, ?, 'vi', 'free', 'done', 20, ?, ?, ?, ?, ?, 1200, ?, 'junior', true)
				returning id""", Long.class, UUID.randomUUID().toString().replace("-", "").substring(0, 12), user.id(),
				Timestamp.from(start), Timestamp.from(start.plus(Duration.ofMinutes(15))), mcqScore / 5, mcqScore,
				Timestamp.from(start.plus(Duration.ofMinutes(20))), mcqScore);
	}

	/** A shown question (answer 0, jvm, mid): {@code pick} null = timed out or skipped. */
	private void item(long attemptId, int position, String name, Integer pick, boolean timedOut, Instant servedAt,
			int millis) {
		jdbc.update("""
				insert into level_test_item (attempt_id, position, slug, topic, area, level, answer, options, served_at,
				    answered_at, pick, correct, timed_out)
				values (?, ?, ?, 'jvm', 'jvm', 'mid', 0, '{0,1,2,3}', ?, ?, ?, ?, ?)""", attemptId, position, prefix + name,
				Timestamp.from(servedAt.plusSeconds(position * 70L)),
				Timestamp.from(servedAt.plusSeconds(position * 70L).plusMillis(millis)), pick,
				pick != null && pick == 0, timedOut);
	}

}
