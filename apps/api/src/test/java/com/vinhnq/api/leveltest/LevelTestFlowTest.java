package com.vinhnq.api.leveltest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.coderun.application.CodeRunService;
import com.vinhnq.api.coderun.domain.CodeJob;
import com.vinhnq.api.coderun.domain.RunMode;
import com.vinhnq.api.coderun.domain.TestCase;
import com.vinhnq.api.leveltest.application.LevelTestBoard;
import com.vinhnq.api.leveltest.application.LevelTestService;
import com.vinhnq.api.leveltest.domain.LevelTest.Attempt;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import com.vinhnq.api.leveltest.domain.LevelTest.Signals;
import com.vinhnq.api.leveltest.domain.LevelTest.Status;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.leveltest.domain.LevelTestLimitException;
import com.vinhnq.api.leveltest.domain.TestLevel;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.user.domain.AppUser;
import jakarta.servlet.http.Cookie;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.json.JsonMapper;

/**
 * Level test with the launch flag ON, against a real Postgres. Round-1 timing is driven through the service with
 * explicit instants; HTTP covers the responses (no right option before the end, public result without questions).
 * Each test seeds its own graded questions (slug prefix) in the seven areas and its own members.
 */
@TestPropertySource(properties = "app.level-test.public=true")
class LevelTestFlowTest extends IntegrationTestSupport {

	@Autowired
	LevelTestService levelTests;

	@Autowired
	LevelTestBoard board;

	@Autowired
	CodeRunService codeRuns;

	@Autowired
	JsonMapper json;

	private String prefix;

	private Instant t0;

	@BeforeEach
	void seed() {
		prefix = "lt2-" + UUID.randomUUID().toString().substring(0, 8) + "-";
		t0 = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		for (LevelTestArea area : LevelTestArea.values()) {
			for (String level : List.of("junior", "mid", "senior")) {
				for (int i = 0; i < 3; i++) {
					question(area.topics().getFirst(), area.key() + "-" + level + "-" + i, level, i % 4);
				}
			}
		}
		jdbc.update("""
				insert into code_runner (id, slots, busy) values ('test-runner', 2, 0)
				on conflict (id) do update set seen_at = now(), slots = 2""");
	}

	@AfterEach
	void cleanUp() {
		jdbc.update("update code_job set status = 'FAILED' where status in ('QUEUED', 'RUNNING')");
	}

	// --- start and tier limits ------------------------------------------------------------------------------

	@Test
	void givenFreeMember_whenStarted_thenTwentyQuestionsOneShownAtATimeWithoutTheRightOption() throws Exception {
		AppUser member = existingUser();

		String body = mvc.perform(post("/api/level-test/attempts").with(signedInAs(member)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"lang\":\"vi\"}"))
			.andExpect(status().isCreated())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.tier").value("free"))
			.andExpect(jsonPath("$.status").value("mcq"))
			.andExpect(jsonPath("$.total").value(20))
			.andExpect(jsonPath("$.current.position").value(0))
			.andExpect(jsonPath("$.current.options").value(4))
			.andExpect(jsonPath("$.current.deadline").exists())
			.andExpect(jsonPath("$.result").value(nullValue()))
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(body).doesNotContain("\"answer\"").doesNotContain("\"pick\"");
		// Starting again returns the open attempt (one at a time).
		String id = JsonPath.read(body, "$.id");
		mvc.perform(post("/api/level-test/attempts").with(signedInAs(member)).with(xsrf()))
			.andExpect(jsonPath("$.id").value(id));
		// Someone else cannot read it.
		mvc.perform(get("/api/level-test/attempts/{id}", id).with(signedInAs(existingUser())))
			.andExpect(status().isNotFound());
		// Guests: members only (sign in first).
		mvc.perform(get("/api/level-test/me")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenFreeMemberWhoFinished_whenStartingAgainWithin30Days_thenLimitedUntilTheDayAfter() {
		AppUser member = existingUser();
		Attempt done = finishAll(levelTests.start(member.id(), "vi", t0), 10);
		assertThat(done.status()).isEqualTo(Status.DONE);

		assertThatThrownBy(() -> levelTests.start(member.id(), "vi", t0.plus(29, ChronoUnit.DAYS)))
			.isInstanceOfSatisfying(LevelTestLimitException.class,
					ex -> assertThat(ex.nextStartAt()).isEqualTo(t0.plus(30, ChronoUnit.DAYS)));
		assertThat(levelTests.eligibility(member.id(), t0.plus(1, ChronoUnit.DAYS)).canStart()).isFalse();
		assertThat(levelTests.start(member.id(), "vi", t0.plus(30, ChronoUnit.DAYS)).status()).isEqualTo(Status.MCQ);
	}

	@Test
	void givenProMember_whenStartingAgain_thenOncePerSevenDays() throws Exception {
		AppUser pro = proUser();
		Attempt first = levelTests.start(pro.id(), "vi", t0);
		assertThat(first.tier().key()).isEqualTo("pro");
		finishRoundOne(first, 10);
		levelTests.finishCode(pro.id(), first.publicId(), "class Main {}", t0.plusSeconds(400));

		assertThatThrownBy(() -> levelTests.start(pro.id(), "vi", t0.plus(6, ChronoUnit.DAYS)))
			.isInstanceOf(LevelTestLimitException.class);
		assertThat(levelTests.start(pro.id(), "vi", t0.plus(7, ChronoUnit.DAYS)).publicId()).isNotEqualTo(first.publicId());
		mvc.perform(post("/api/level-test/attempts").with(signedInAs(pro)).with(xsrf()))
			.andExpect(status().isCreated());
	}

	@Test
	void givenMaxMember_whenStartingAgain_thenOncePerThreeDaysBothRoundsAndMaxInEligibility() throws Exception {
		AppUser max = maxUser(Instant.now().plus(20, ChronoUnit.DAYS));
		Attempt first = levelTests.start(max.id(), "vi", t0);
		assertThat(first.tier().key()).as("Max runs as Pro").isEqualTo("pro");
		assertThat(finishRoundOne(first, 10).status()).as("both rounds").isEqualTo(Status.CODING);
		levelTests.finishCode(max.id(), first.publicId(), "class Main {}", t0.plusSeconds(400));

		assertThatThrownBy(() -> levelTests.start(max.id(), "vi", t0.plus(2, ChronoUnit.DAYS)))
			.isInstanceOfSatisfying(LevelTestLimitException.class,
					ex -> assertThat(ex.nextStartAt()).isEqualTo(t0.plus(3, ChronoUnit.DAYS)));
		assertThat(levelTests.eligibility(max.id(), t0.plus(1, ChronoUnit.DAYS)))
			.matches(e -> e.max() && !e.canStart() && e.nextStartAt().equals(t0.plus(3, ChronoUnit.DAYS)));
		assertThat(levelTests.start(max.id(), "vi", t0.plus(3, ChronoUnit.DAYS)).publicId())
			.isNotEqualTo(first.publicId());
		mvc.perform(get("/api/level-test/me").with(signedInAs(max)))
			.andExpect(jsonPath("$.tier").value("pro"))
			.andExpect(jsonPath("$.max").value(true));
	}

	@Test
	void givenProOrFreeMember_whenAskingEligibility_thenNoMaxAndMaxHiddenBeforeLaunch() throws Exception {
		mvc.perform(get("/api/level-test/me").with(signedInAs(proUser())))
			.andExpect(jsonPath("$.tier").value("pro"))
			.andExpect(jsonPath("$.max").value(false))
			.andExpect(jsonPath("$.maxVisible").value(false));
		mvc.perform(get("/api/level-test/me").with(signedInAs(existingUser())))
			.andExpect(jsonPath("$.tier").value("free"))
			.andExpect(jsonPath("$.max").value(false));
		// Staff preview Max (and stay unlimited).
		mvc.perform(get("/api/level-test/me").with(signedInAs(admin())))
			.andExpect(jsonPath("$.max").value(true))
			.andExpect(jsonPath("$.maxVisible").value(true));
	}

	@Test
	void givenMaxExpired_whenStartingAgain_thenBackToTheProSevenDays() {
		AppUser member = proUser();
		jdbc.update("insert into entitlement (user_id, plan, source, starts_at, expires_at) values (?, 'MAX', 'MANUAL', now() - interval '30 days', now() - interval '1 day')",
				member.id());
		Attempt first = levelTests.start(member.id(), "vi", t0);
		levelTests.finishCode(member.id(), finishRoundOne(first, 10).publicId(), "class Main {}", t0.plusSeconds(400));

		assertThatThrownBy(() -> levelTests.start(member.id(), "vi", t0.plus(3, ChronoUnit.DAYS)))
			.isInstanceOfSatisfying(LevelTestLimitException.class,
					ex -> assertThat(ex.nextStartAt()).isEqualTo(t0.plus(7, ChronoUnit.DAYS)));
	}

	// --- Max verified-level badge on the public profile ------------------------------------------------------

	@Test
	void givenMaxWithAVerifiedAttemptAndPublicProfile_whenProfileRead_thenBadgeShowsLatestVerifiedLevelAndDate()
			throws Exception {
		AppUser max = publicProfile(maxUser(Instant.now().plus(20, ChronoUnit.DAYS)));
		Instant olderAt = Instant.parse("2026-11-01T03:00:00Z");
		Instant newerAt = Instant.parse("2026-11-20T03:00:00Z");
		doneAs(max, olderAt, "middle", true);
		doneAs(max, newerAt, "senior", true);

		mvc.perform(get("/api/profiles/{u}", usernameOf(max)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.verifiedLevel.level").value("senior"))
			.andExpect(jsonPath("$.verifiedLevel.verifiedAt").value(newerAt.toString()));
	}

	@Test
	void givenMaxWhoseLatestAttemptIsFlagged_whenProfileRead_thenBadgeShowsTheLastVerifiedOneOrNothing()
			throws Exception {
		AppUser max = publicProfile(maxUser(Instant.now().plus(20, ChronoUnit.DAYS)));
		Instant verifiedAt = Instant.parse("2026-11-01T03:00:00Z");
		doneAs(max, verifiedAt, "middle", true);
		doneAs(max, Instant.parse("2026-11-20T03:00:00Z"), "senior", false);

		mvc.perform(get("/api/profiles/{u}", usernameOf(max)))
			.andExpect(jsonPath("$.verifiedLevel.level").value("middle"))
			.andExpect(jsonPath("$.verifiedLevel.verifiedAt").value(verifiedAt.toString()));

		AppUser onlyFlagged = publicProfile(maxUser(Instant.now().plus(20, ChronoUnit.DAYS)));
		doneAs(onlyFlagged, Instant.parse("2026-11-20T03:00:00Z"), "senior", false);
		mvc.perform(get("/api/profiles/{u}", usernameOf(onlyFlagged)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.verifiedLevel").value(nullValue()));
	}

	@Test
	void givenNoActiveMax_whenProfileRead_thenNoBadgeButHistoryStays() throws Exception {
		AppUser expired = publicProfile(maxUser(Instant.now().minus(1, ChronoUnit.DAYS)));
		doneAs(expired, Instant.parse("2026-11-20T03:00:00Z"), "senior", true);
		AppUser pro = publicProfile(proUser());
		doneAs(pro, Instant.parse("2026-11-20T03:00:00Z"), "senior", true);

		mvc.perform(get("/api/profiles/{u}", usernameOf(expired)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.verifiedLevel").value(nullValue()));
		mvc.perform(get("/api/profiles/{u}", usernameOf(pro)))
			.andExpect(jsonPath("$.verifiedLevel").value(nullValue()));
		assertThat(levelTests.history(expired.id())).hasSize(1);
	}

	@Test
	void givenMaxWhoseOnlyVerifiedAttemptIsFreeRoundOneOnly_whenProfileRead_thenNoBadge() throws Exception {
		AppUser member = publicProfile(existingUser());
		doneAs(member, Instant.parse("2026-11-20T03:00:00Z"), "senior", true);
		assertThat(jdbc.queryForObject("select tier from level_test_attempt where user_id = ?", String.class,
				member.id())).isEqualTo("free");
		jdbc.update("insert into entitlement (user_id, plan, source, starts_at, expires_at) values (?, 'MAX', 'MANUAL', now(), now() + interval '20 days')",
				member.id());

		mvc.perform(get("/api/profiles/{u}", usernameOf(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.verifiedLevel").value(nullValue()));
	}

	@Test
	void givenMaxLaunched_whenGuestOrMemberAsks_thenMaxIsVisibleToEveryone() throws Exception {
		mvc.perform(get("/api/level-test/enabled")).andExpect(jsonPath("$.maxLaunched").value(false));
		jdbc.update("update pro_max_launch set enabled = true");
		try {
			mvc.perform(get("/api/level-test/enabled")).andExpect(jsonPath("$.maxLaunched").value(true));
			mvc.perform(get("/api/level-test/me").with(signedInAs(existingUser())))
				.andExpect(jsonPath("$.max").value(false))
				.andExpect(jsonPath("$.maxVisible").value(true));
		}
		finally {
			jdbc.update("update pro_max_launch set enabled = false");
		}
	}

	@Test
	void givenMaxWithPrivateProfile_whenProfileRead_thenNotFound() throws Exception {
		AppUser max = maxUser(Instant.now().plus(20, ChronoUnit.DAYS));
		String username = "ltmax" + ThreadLocalRandom.current().nextInt(1_000_000, 9_999_999);
		jdbc.update("update app_user set username = ?, profile_public = false where id = ?", username, max.id());
		doneAs(max, Instant.parse("2026-11-20T03:00:00Z"), "senior", true);

		mvc.perform(get("/api/profiles/{u}", username)).andExpect(status().isNotFound());
	}

	@Test
	void givenAnEarlierAttempt_whenTheNextIsDrawn_thenItsQuestionsAreAvoided() {
		AppUser member = existingUser();
		Attempt first = finishAll(levelTests.start(member.id(), "vi", t0), 10);
		jdbc.update("update level_test_attempt set started_at = started_at - interval '40 days' where public_id = ?", first.publicId());

		Attempt second = levelTests.start(member.id(), "vi", t0);

		List<String> before = first.items().stream().map(Item::slug).toList();
		assertThat(second.items()).extracting(Item::slug).doesNotContainAnyElementsOf(before);
	}

	// --- timing ---------------------------------------------------------------------------------------------

	@Test
	void givenAQuestion_whenAnsweredLateOrNotAtAll_thenTimedOutAndTheNextOneShows() {
		AppUser member = existingUser();
		Attempt attempt = levelTests.start(member.id(), "vi", t0);
		Item first = attempt.items().getFirst();

		// 70 s later: the answer is too late, counts as a time-out even if it was right.
		Attempt after = levelTests.answer(member.id(), attempt.publicId(), 0, first.options().indexOf(first.answer()), t0.plusSeconds(70));
		assertThat(after.items().getFirst()).matches(Item::timedOut).matches(i -> i.pick() == null);
		assertThat(after.current().orElseThrow().position()).isEqualTo(1);

		// Nobody answers question 2: reading the attempt after its time closes it and shows question 3.
		Instant shown2 = after.items().get(1).servedAt();
		Attempt later = levelTests.mine(member.id(), attempt.publicId(), shown2.plusSeconds(64));
		assertThat(later.items().get(1).timedOut()).isTrue();
		assertThat(later.current().orElseThrow().position()).isEqualTo(2);

		// An answer for a question that is not the current one changes nothing.
		Attempt stale = levelTests.answer(member.id(), attempt.publicId(), 0, 1, shown2.plusSeconds(65));
		assertThat(stale.current().orElseThrow().position()).isEqualTo(2);
	}

	// --- grading and thresholds -----------------------------------------------------------------------------

	@Test
	void givenAllRightAtAHumanPace_whenFinished_thenSeniorHundredVerified() {
		AppUser member = existingUser();
		Attempt done = finishAll(levelTests.start(member.id(), "vi", t0), 10);

		assertThat(done.mcqScore()).isEqualTo(100);
		assertThat(done.score()).isEqualTo(100);
		assertThat(done.level()).isEqualTo(TestLevel.SENIOR);
		assertThat(done.verified()).isTrue();
		assertThat(funnelRows(member.id(), "level_test_finished")).isEqualTo(1);
	}

	@Test
	void givenOnlyJuniorAndMidRight_whenFinished_thenMiddleAndSeniorsCountZero() {
		AppUser member = existingUser();
		Attempt attempt = levelTests.start(member.id(), "vi", t0);
		Attempt done = finishAll(attempt, 10, item -> !item.level().equals("senior"));

		// 7 junior + 7 mid = 21 of 39 weighted = 54%.
		assertThat(done.mcqScore()).isEqualTo(54);
		assertThat(done.level()).isEqualTo(TestLevel.MIDDLE);
	}

	// --- anti-cheat -----------------------------------------------------------------------------------------

	@Test
	void givenAnswersInUnderThreeSeconds_whenFinished_thenFlaggedTooFastAndNotVerified() {
		AppUser member = existingUser();
		Attempt done = finishAll(levelTests.start(member.id(), "vi", t0), 1);

		assertThat(done.flags()).contains("too_fast");
		assertThat(done.verified()).isFalse();
		assertThat(done.level()).isEqualTo(TestLevel.SENIOR);
	}

	@Test
	void givenThreeFocusLosses_whenFinished_thenFlaggedAndSignalsStoredForReview() throws Exception {
		AppUser member = existingUser();
		Attempt attempt = levelTests.start(member.id(), "vi", t0);
		mvc.perform(post("/api/level-test/attempts/{id}/signals", attempt.publicId()).with(signedInAs(member)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"focusLosses\":3,\"fullscreenExits\":1,\"pasteAttempts\":2}"))
			.andExpect(status().isNoContent());
		// Counters only grow.
		levelTests.signals(member.id(), attempt.publicId(), new Signals(1, 0, 0, 0));

		Attempt done = finishAll(attempt, 10);

		assertThat(done.flags()).containsExactly("focus");
		assertThat(done.signals()).isEqualTo(new Signals(3, 1, 2, 0));
		mvc.perform(get("/api/admin/level-test/attempts").param("flagged", "true").with(signedInAs(admin())))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items[?(@.publicId == '" + done.publicId() + "')].flags[0]").value("focus"));
	}

	// --- round 2 --------------------------------------------------------------------------------------------

	@Test
	void givenProMember_whenRoundOneEnds_thenACodingProblemFor25MinutesAndTheBestSubmissionCounts() throws Exception {
		AppUser pro = proUser();
		Attempt coding = finishRoundOne(levelTests.start(pro.id(), "vi", t0), 10);
		assertThat(coding.status()).isEqualTo(Status.CODING);
		assertThat(coding.codeProblem()).isNotBlank();
		Instant now = Instant.now();
		List<TestCase> tests = codeRuns.exercise(coding.codeProblem()).testsFor(RunMode.SUBMIT);

		CodeJob wrong = levelTests.run(pro.id(), coding.publicId(), RunMode.SUBMIT, "class Main { }", now);
		finishJob(wrong.id(), tests.stream().map(t -> "nope").toList());
		CodeJob right = levelTests.run(pro.id(), coding.publicId(), RunMode.SUBMIT, "class Main { /* fixed */ }", now);
		// Still being graded before the deadline: the page is asked to wait.
		assertThatThrownBy(() -> levelTests.finishCode(pro.id(), coding.publicId(), null, now))
			.isInstanceOf(ConflictException.class).hasMessage("grading");
		finishJob(right.id(), tests.stream().map(TestCase::expected).toList());

		Attempt done = levelTests.finishCode(pro.id(), coding.publicId(), "class Main { /* fixed */ }", now);

		assertThat(done.status()).isEqualTo(Status.DONE);
		assertThat(done.codeScore()).isEqualTo(100);
		assertThat(done.codePassed()).isEqualTo(tests.size());
		assertThat(done.score()).isEqualTo(100);
		// After the 25 minutes the round is closed: no more runs.
		Attempt next = finishRoundOne(levelTests.start(proUser().id(), "vi", t0), 10);
		assertThatThrownBy(() -> levelTests.run(next.userId(), next.publicId(), RunMode.RUN, "x",
				next.mcqFinishedAt().plus(26, ChronoUnit.MINUTES)))
			.isInstanceOf(ConflictException.class);
		assertThat(levelTests.mine(next.userId(), next.publicId(), next.mcqFinishedAt().plus(27, ChronoUnit.MINUTES)).status())
			.isEqualTo(Status.DONE);
	}

	@Test
	void givenACopiedSolutionOrALargePaste_whenFinished_thenFlaggedSimilarOrLargeInsert() {
		String source = "class Main { public static void main(String[] a) { int s = 0; for (int i = 0; i < 10; i++) s += i; System.out.println(s); } }";
		Attempt first = finishRoundOne(levelTests.start(proUser().id(), "vi", t0), 10);
		levelTests.finishCode(first.userId(), first.publicId(), source, first.mcqFinishedAt().plusSeconds(60));

		AppUser copier = proUser();
		Attempt second = finishRoundOne(levelTests.start(copier.id(), "vi", t0), 10);
		jdbc.update("update level_test_attempt set code_problem = ? where public_id = ?", first.codeProblem(), second.publicId());
		levelTests.signals(copier.id(), second.publicId(), new Signals(0, 0, 0, 450));
		Attempt done = levelTests.finishCode(copier.id(), second.publicId(), "// mine\n" + source, second.mcqFinishedAt().plusSeconds(60));

		assertThat(done.flags()).contains("similar", "large_insert");
		assertThat(done.verified()).isFalse();
	}

	// --- report and share -----------------------------------------------------------------------------------

	@Test
	void givenFreeAndProResults_whenReportRead_thenFreeSeesWeakestOnlyProSeesEveryMissedAnswer() throws Exception {
		AppUser free = existingUser();
		Attempt freeDone = finishAll(levelTests.start(free.id(), "vi", t0), 10, i -> i.level().equals("junior"));
		mvc.perform(get("/api/level-test/attempts/{id}/report", freeDone.publicId()).with(signedInAs(free)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.full").value(false))
			.andExpect(jsonPath("$.areas", hasSize(0)))
			.andExpect(jsonPath("$.missed", hasSize(0)))
			.andExpect(jsonPath("$.attempt.result.weakArea.area").exists())
			.andExpect(jsonPath("$.attempt.result.level").value("junior"));

		AppUser pro = proUser();
		Attempt proCoding = finishRoundOne(levelTests.start(pro.id(), "vi", t0), 10,
				i -> !i.level().equals("senior"));
		levelTests.finishCode(pro.id(), proCoding.publicId(), "class Main {}", proCoding.mcqFinishedAt().plusSeconds(30));
		mvc.perform(get("/api/level-test/attempts/{id}/report", proCoding.publicId()).with(signedInAs(pro)))
			.andExpect(jsonPath("$.full").value(true))
			.andExpect(jsonPath("$.areas", hasSize(7)))
			.andExpect(jsonPath("$.missed", hasSize(6)))
			.andExpect(jsonPath("$.missed[0].answer").exists())
			.andExpect(jsonPath("$.missed[0].pick").exists())
			.andExpect(jsonPath("$.next").isArray());
	}

	@Test
	void givenAFinishedResult_whenShared_thenThePublicPageHasLevelScoreAndVerifiedOnly() throws Exception {
		AppUser member = existingUser();
		Attempt open = levelTests.start(member.id(), "vi", t0);
		mvc.perform(post("/api/level-test/attempts/{id}/share", open.publicId()).with(signedInAs(member)).with(xsrf()))
			.andExpect(status().isConflict());
		mvc.perform(get("/api/level-test/results/{id}", open.publicId())).andExpect(status().isNotFound());

		Attempt done = finishAll(open, 10);
		mvc.perform(post("/api/level-test/attempts/{id}/share", done.publicId()).with(signedInAs(member)).with(xsrf()))
			.andExpect(jsonPath("$.id").value(done.publicId()));

		String body = mvc.perform(get("/api/level-test/results/{id}", done.publicId()))
			.andExpect(status().isOk())
			.andExpect(header().string("Set-Cookie", nullValue()))
			.andExpect(jsonPath("$.level").value("senior"))
			.andExpect(jsonPath("$.verified").value(true))
			.andReturn()
			.getResponse()
			.getContentAsString();
		Map<String, Object> fields = JsonPath.read(body, "$");
		assertThat(fields.keySet()).containsExactlyInAnyOrder("id", "lang", "level", "score", "mcqCorrect", "total",
				"codeScore", "verified", "weeklyRank", "finishedAt");
		assertThat(body).doesNotContain(prefix);
		assertThat(funnelRows(member.id(), "level_test_shared")).isEqualTo(1);
	}

	@Test
	void givenASharedLink_whenANewAccountSignsIn_thenTheSharerIsCreditedOnceOldAccountsAreNot() throws Exception {
		AppUser sharer = existingUser();
		Attempt done = finishAll(levelTests.start(sharer.id(), "vi", t0), 10);
		AppUser newcomer = existingUser();
		AppUser old = existingUser();
		jdbc.update("update app_user set created_at = now() - interval '10 days' where id = ?", old.id());

		mvc.perform(get("/api/me").with(signedInAs(newcomer)).cookie(new Cookie("sr_ltby", done.publicId())))
			.andExpect(header().stringValues("Set-Cookie", org.hamcrest.Matchers.hasItem(org.hamcrest.Matchers.startsWith("sr_ltby=;"))));
		mvc.perform(get("/api/me").with(signedInAs(newcomer)).cookie(new Cookie("sr_ltby", done.publicId())));
		mvc.perform(get("/api/me").with(signedInAs(old)).cookie(new Cookie("sr_ltby", done.publicId())));
		mvc.perform(get("/api/me").with(signedInAs(sharer)).cookie(new Cookie("sr_ltby", done.publicId())));

		assertThat(jdbc.queryForList("select user_id from level_test_referral where sharer_id = ?", Long.class, sharer.id()))
			.containsExactly(newcomer.id());
		assertThat(funnelRows(newcomer.id(), "level_test_signup")).isEqualTo(1);
	}

	// --- weekly board and prizes ----------------------------------------------------------------------------

	@Test
	void givenVerifiedProAttempts_whenRanked_thenByScoreThenShorterTimeFlaggedFreeAndStaffLeftOut() {
		LocalDate week = LocalDate.of(2040 + ThreadLocalRandom.current().nextInt(500), 1, 2).with(java.time.DayOfWeek.MONDAY);
		Attempt slow = proDone(90, 900, week, true);
		Attempt fast = proDone(90, 600, week, true);
		Attempt best = proDone(95, 1200, week, true);
		proDone(99, 300, week, false);
		Attempt free = finishAll(levelTests.start(existingUser().id(), "vi", t0), 10);
		jdbc.update("update level_test_attempt set week_start = ? where id = ?", week, free.id());

		assertThat(board.board(week, 10)).extracting(r -> r.publicId())
			.containsExactly(best.publicId(), fast.publicId(), slow.publicId());
	}

	@Test
	void givenLastWeeksTop3_whenThePrizeJobRunsTwice_thenEachGetsOneMonthOnceAndARevokeTakesItBack() throws Exception {
		LocalDate week = LocalDate.of(2040 + ThreadLocalRandom.current().nextInt(500), 6, 1).with(java.time.DayOfWeek.MONDAY);
		Attempt first = proDone(97, 500, week, true);
		Attempt second = proDone(96, 500, week, true);
		Attempt third = proDone(95, 500, week, true);
		Attempt fourth = proDone(94, 500, week, true);
		Instant end = expiryOf(first.userId());

		assertThat(board.award(week, Instant.now())).isEqualTo(3);
		assertThat(board.award(week, Instant.now())).isZero();

		assertThat(jdbc.queryForList("select user_id from level_test_prize where week_start = ? order by rank", Long.class, week))
			.containsExactly(first.userId(), second.userId(), third.userId());
		assertThat(expiryOf(first.userId())).isAfterOrEqualTo(end.plus(28, ChronoUnit.DAYS));
		assertThat(jdbc.queryForObject("select count(*) from level_test_prize where user_id = ?", Integer.class, fourth.userId())).isZero();
		assertThat(jdbc.queryForObject("select count(*) from mail_outbox where kind = 'level_test_prize' and recipient = (select email from app_user where id = ?)",
				Integer.class, first.userId())).isEqualTo(1);

		long prizeId = jdbc.queryForObject("select id from level_test_prize where week_start = ? and rank = 1", Long.class, week);
		AppUser owner = existingUser(com.vinhnq.api.rbac.domain.SystemRole.OWNER);
		mvc.perform(post("/api/admin/level-test/prizes/{id}/revoke", prizeId).with(signedInAs(owner)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"reason\":\"copied answers\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.revokeReason").value("copied answers"));
		assertThat(expiryOf(first.userId())).isEqualTo(end);
		mvc.perform(get("/api/admin/level-test/prizes").with(signedInAs(existingUser())))
			.andExpect(status().isForbidden());
	}

	// --- helpers --------------------------------------------------------------------------------------------

	/** Round 1 end to end: each question answered right, {@code gap} seconds after it shows. */
	private Attempt finishRoundOne(Attempt attempt, int gap) {
		return finishRoundOne(attempt, gap, i -> true);
	}

	/** Like above; questions failing {@code right} get a wrong option. */
	private Attempt finishRoundOne(Attempt attempt, int gap, java.util.function.Predicate<Item> right) {
		Attempt current = attempt;
		while (current.current().isPresent()) {
			Item item = current.current().get();
			int shown = item.options().indexOf(item.answer());
			int pick = right.test(item) ? shown : (shown + 1) % 4;
			current = levelTests.answer(current.userId(), current.publicId(), item.position(), pick,
					item.servedAt().plusSeconds(gap));
		}
		return current;
	}

	private Attempt finishAll(Attempt attempt, int gap) {
		return finishAll(attempt, gap, i -> true);
	}

	private Attempt finishAll(Attempt attempt, int gap, java.util.function.Predicate<Item> right) {
		Attempt done = finishRoundOne(attempt, gap, right);
		assertThat(done.status()).as("free attempts end after round 1").isEqualTo(Status.DONE);
		return done;
	}

	/** A finished, ranked-ready Pro attempt with the given score and time in {@code week}. */
	private Attempt proDone(int score, int seconds, LocalDate week, boolean verified) {
		AppUser pro = proUser();
		Attempt coding = finishRoundOne(levelTests.start(pro.id(), "vi", t0), 10);
		Attempt done = levelTests.finishCode(pro.id(), coding.publicId(), "class Main {}", coding.mcqFinishedAt().plusSeconds(30));
		jdbc.update("update level_test_attempt set score = ?, seconds = ?, week_start = ?, verified = ?, finished_at = ? where id = ?",
				score, seconds, week, verified, Timestamp.from(Instant.now()), done.id());
		return done;
	}

	private AppUser proUser() {
		AppUser user = existingUser();
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at, note) values (?, 'MANUAL', now(), now() + interval '20 days', 'level test')",
				user.id());
		return user;
	}

	/** A member with Max until {@code until} (in the past = expired Max, so no Pro either). */
	private AppUser maxUser(Instant until) {
		AppUser user = existingUser();
		jdbc.update("insert into entitlement (user_id, plan, source, starts_at, expires_at) values (?, 'MAX', 'MANUAL', ?, ?)",
				user.id(), Timestamp.from(until.minus(30, ChronoUnit.DAYS)), Timestamp.from(until));
		return user;
	}

	/** Gives the member a username and makes the profile public. */
	private AppUser publicProfile(AppUser user) {
		String username = "ltmax" + ThreadLocalRandom.current().nextInt(1_000_000, 9_999_999);
		jdbc.update("update app_user set username = ?, profile_public = true where id = ?", username, user.id());
		return user;
	}

	private String usernameOf(AppUser user) {
		return jdbc.queryForObject("select username from app_user where id = ?", String.class, user.id());
	}

	/** A finished attempt of {@code user} at {@code at} with the given level; {@code verified} false = flagged. */
	private void doneAs(AppUser user, Instant at, String level, boolean verified) {
		Attempt attempt = levelTests.start(user.id(), "vi", t0);
		Attempt after = finishRoundOne(attempt, 10);
		if (after.status() == Status.CODING) {
			levelTests.finishCode(user.id(), after.publicId(), "class Main {}", after.mcqFinishedAt().plusSeconds(30));
		}
		jdbc.update("""
				update level_test_attempt set level = ?, verified = ?, flags = ?::text[], finished_at = ?,
				    started_at = started_at - interval '400 days'
				where public_id = ?""", level, verified, verified ? "{}" : "{focus}", Timestamp.from(at),
				attempt.publicId());
	}

	private AppUser admin() {
		return existingUser(com.vinhnq.api.rbac.domain.SystemRole.ADMIN);
	}

	private Instant expiryOf(long userId) {
		return jdbc.queryForObject("select max(expires_at) from entitlement where user_id = ? and revoked_at is null",
				Timestamp.class, userId).toInstant();
	}

	private int funnelRows(long userId, String event) {
		return jdbc.queryForObject("select count(*) from funnel_event where user_id = ? and event = ?", Integer.class,
				userId, event);
	}

	/** What a runner does when it finishes: one stdout per test into code_job.result. */
	private void finishJob(UUID id, List<String> stdouts) throws Exception {
		List<Map<String, Object>> tests = stdouts.stream()
			.map(out -> Map.<String, Object>of("exit", 0, "timeMs", 40, "memoryKb", 30000, "timedOut", false,
					"outputExceeded", false, "stdout", out, "stderr", ""))
			.toList();
		String result = json.writeValueAsString(Map.of("bootId", "b", "compile",
				Map.of("ok", true, "timeMs", 900, "timedOut", false, "output", ""), "tests", tests));
		jdbc.update("update code_job set status = 'DONE', result = ?::jsonb, runner_id = 'test-runner', finished_at = now() where id = ?",
				result, id);
	}

	private void question(String topic, String name, String level, int answer) {
		String slug = prefix + name;
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_access, level, quiz_answer)
				values ('question', ?, ?, ?, ?, ?, 'epoch', ?, 'free', ?, ?)""", slug, "Câu " + name, "Question " + name,
				topic, topic, slug, level, answer);
	}

}
