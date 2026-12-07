package com.vinhnq.api.challenge;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.challenge.application.DailyChallengeService;
import com.vinhnq.api.challenge.domain.Challenge;
import com.vinhnq.api.challenge.domain.ChallengeKind;
import com.vinhnq.api.challenge.domain.ChallengeRules;
import com.vinhnq.api.coderun.application.ExerciseCatalog;
import com.vinhnq.api.coderun.domain.Exercise;
import com.vinhnq.api.coderun.domain.ExerciseRunGraded;
import com.vinhnq.api.coderun.domain.RunMode;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.security.MemberAlias;
import com.vinhnq.api.shared.security.SessionAuthentication;
import com.vinhnq.api.user.domain.AppUser;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;

/**
 * Daily challenge against a real Postgres. Each test works on its own far-future dates (days are global rows) and its
 * own catalog items (slug prefix), so tests never share state.
 */
class DailyChallengeTest extends IntegrationTestSupport {

	@Autowired
	MemberAlias aliases;

	@Autowired
	DailyChallengeService challenges;

	@Autowired
	ExerciseCatalog exercises;

	@Autowired
	JdbcIndexedSessionRepository sessions;

	private String prefix;

	@BeforeEach
	void prefix() {
		prefix = "dc-" + UUID.randomUUID().toString().substring(0, 8) + "-";
	}

	// --- selection ------------------------------------------------------------------------------------------

	@Test
	void givenVietnamMidnight_whenTodayAsked_thenDayRollsOverAtMidnightAndPickIsStable() {
		question("a", "free", null);
		question("b", "free", null);
		// Mon 2031-12-01 23:59:59 in Vietnam = 16:59:59Z; one second later it is Tuesday there.
		Instant mondayLate = Instant.parse("2031-12-01T16:59:59Z");
		Instant tuesday = Instant.parse("2031-12-01T17:00:00Z");
		clearDays(LocalDate.parse("2031-12-01"), LocalDate.parse("2031-12-02"));

		Challenge.Today monday = challenges.today(mondayLate).orElseThrow();
		Challenge.Today tue = challenges.today(tuesday).orElseThrow();

		assertThat(monday.day()).isEqualTo(LocalDate.parse("2031-12-01"));
		assertThat(monday.kind()).isEqualTo(ChallengeKind.QUIZ);
		assertThat(monday.tomorrowKind()).isEqualTo(ChallengeKind.CODE);
		assertThat(monday.endsAt()).isEqualTo(tuesday);
		assertThat(tue.day()).isEqualTo(LocalDate.parse("2031-12-02"));
		assertThat(tue.kind()).isEqualTo(ChallengeKind.CODE);
		assertThat(challenges.codePool()).contains(tue.item());

		// Stored on first request: content added later never changes the day.
		question("0-new-first", "free", null);
		assertThat(challenges.today(mondayLate.minusSeconds(3600)).orElseThrow().item()).isEqualTo(monday.item());
		assertThat(jdbc.queryForObject("select count(*) from daily_challenge where day = '2031-12-01'", Integer.class))
			.isEqualTo(1);
	}

	@Test
	void givenSamePool_whenPicked_thenSameItemPerDateAndRecentItemsSkipped() {
		List<String> pool = List.of("a", "b", "c", "d", "e");
		LocalDate day = LocalDate.parse("2031-03-04");
		assertThat(ChallengeRules.pick(day, pool, Set.of())).isEqualTo(ChallengeRules.pick(day, pool, Set.of()));
		String first = ChallengeRules.pick(day, pool, Set.of());
		assertThat(ChallengeRules.pick(day, pool, Set.of(first))).isNotEqualTo(first);
		// Everything recently used: fall back to the whole pool rather than no challenge.
		assertThat(pool).contains(ChallengeRules.pick(day, pool, Set.copyOf(pool)));
	}

	@Test
	void givenWeekdays_whenKindAsked_thenQuizMonWedFriWeekendCodeTueThu() {
		LocalDate monday = LocalDate.parse("2031-12-01");
		assertThat(List.of(0, 1, 2, 3, 4, 5, 6).stream().map(i -> ChallengeRules.kindFor(monday.plusDays(i))).toList())
			.containsExactly(ChallengeKind.QUIZ, ChallengeKind.CODE, ChallengeKind.QUIZ, ChallengeKind.CODE,
					ChallengeKind.QUIZ, ChallengeKind.QUIZ, ChallengeKind.QUIZ);
		assertThat(ChallengeRules.isWeekend(monday.plusDays(5))).isTrue();
	}

	// --- no Pro content -------------------------------------------------------------------------------------

	@Test
	void givenMixedAccess_whenPoolsBuilt_thenOnlyFreeItems() {
		String free = question("free", "free", null);
		String pro = question("pro", "pro", null);
		String proOnly = question("pro-only", "pro_only", null);
		String noAccess = question("default", null, null); // questions default to pro
		String overriddenPro = question("over-pro", "free", null);
		override(overriddenPro, "*", "access", "pro");
		String overriddenFree = question("over-free", "pro", null);
		override(overriddenFree, "*", "access", "free");
		String viPro = question("vi-pro", "free", null);
		override(viPro, "vi", "access", "pro");
		String hidden = question("hidden", "free", null);
		override(hidden, "*", "status", "hidden");

		List<String> pool = challenges.quizPool(LocalDate.parse("2031-12-03"), Instant.now());
		assertThat(pool).contains(free, overriddenFree).doesNotContain(pro, proOnly, noAccess, overriddenPro, viPro, hidden);
		// The whole pool, not only this test's items: every question in it is free right now.
		for (String slug : pool) {
			assertThat(jdbc.queryForObject("""
					select coalesce(s.access, i.fm_access, 'pro') from content_item i
					left join content_status s on s.content_type = i.content_type and s.slug = i.slug and s.lang = '*'
					where i.content_type = 'question' and i.slug = ?""", String.class, slug)).as(slug).isEqualTo("free");
		}
		assertThat(challenges.codePool()).isNotEmpty().allSatisfy(slug -> {
			Exercise exercise = exercises.find(slug).orElseThrow();
			assertThat(exercise.meta().access()).isEqualTo(Exercise.Access.FREE);
			assertThat(exercise.meta().kind()).isEqualTo(Exercise.Kind.FIX_AI);
			assertThat(exercise.meta().minutes()).isLessThanOrEqualTo(ChallengeRules.MAX_CODE_MINUTES);
		});
	}

	@Test
	void givenWeekend_whenQuizPool_thenJuniorQuestionsOnly() {
		String junior = question("junior", "free", "junior");
		String senior = question("senior", "free", "senior");
		assertThat(challenges.quizPool(LocalDate.parse("2031-12-06"), Instant.now())).contains(junior).doesNotContain(senior);
		assertThat(challenges.quizPool(LocalDate.parse("2031-12-05"), Instant.now())).contains(junior, senior);
	}

	// --- completion -----------------------------------------------------------------------------------------

	@Test
	void givenQuizDay_whenAnsweredTwice_thenOneRowFirstResultKept() {
		question("q", "free", null);
		AppUser user = existingUser();
		Instant wednesday = Instant.parse("2031-12-03T03:00:00Z");
		clearDays(LocalDate.parse("2031-12-03"), LocalDate.parse("2031-12-03"));

		Challenge.Outcome wrong = challenges.answerQuiz(user.id(), false, wednesday);
		Challenge.Outcome right = challenges.answerQuiz(user.id(), true, wednesday.plusSeconds(60));
		challenges.answerQuiz(user.id(), true, wednesday.plusSeconds(120));

		assertThat(wrong.recorded()).isTrue();
		assertThat(wrong.status().done()).isTrue();
		assertThat(wrong.status().correct()).isFalse();
		assertThat(wrong.status().streak()).isEqualTo(1);
		assertThat(right.status().correct()).isTrue();
		assertThat(right.status().firstCorrect()).isFalse();
		assertThat(jdbc.queryForObject("select attempts from daily_challenge_done where user_id = ?", Integer.class,
				user.id())).isEqualTo(3);
		assertThat(jdbc.queryForObject("select correct_at from daily_challenge_done where user_id = ?", Instant.class,
				user.id())).isEqualTo(wednesday.plusSeconds(60));
		assertThat(jdbc.queryForObject("select count(*) from funnel_event where user_id = ? and event = 'challenge_done'",
				Integer.class, user.id())).isEqualTo(1);
	}

	@Test
	void givenCodeDay_whenRunsGraded_thenOnlyTodaysExerciseCounts() {
		AppUser user = existingUser();
		Instant tuesday = Instant.parse("2031-12-09T03:00:00Z");
		clearDays(LocalDate.parse("2031-12-09"), LocalDate.parse("2031-12-09"));
		String item = challenges.today(tuesday).orElseThrow().item();

		assertThat(challenges.codeRun(new ExerciseRunGraded(user.id(), "not-" + item, RunMode.RUN, true, true), tuesday)
			.recorded()).isFalse();
		assertThat(challenges.codeRun(new ExerciseRunGraded(user.id(), item, RunMode.RUN, true, true), tuesday)
			.status()).satisfies(s -> {
				assertThat(s.correct()).isTrue();
				assertThat(s.firstCorrect()).isTrue();
			});
		org.assertj.core.api.Assertions
			.assertThatThrownBy(() -> challenges.answerQuiz(user.id(), true, tuesday))
			.isInstanceOf(ConflictException.class);
	}

	@Test
	void givenDaysWithGaps_whenStatus_thenStreakCountsConsecutiveDaysOnly() {
		AppUser user = existingUser();
		LocalDate base = LocalDate.parse("2031-06-01");
		for (int offset : new int[] { 0, 1, 2, 4, 5 }) {
			jdbc.update("""
					insert into daily_challenge_done (user_id, day, kind, correct, first_correct)
					values (?, ?, 'quiz', true, true)""", user.id(), base.plusDays(offset));
		}
		// Day 5 done: 4 and 5 count, the gap at 3 stops it.
		assertThat(challenges.status(user.id(), noonOf(base.plusDays(5))).streak()).isEqualTo(2);
		// Day 6 still open: yesterday's streak holds.
		assertThat(challenges.status(user.id(), noonOf(base.plusDays(6))).streak()).isEqualTo(2);
		// Day 7: a whole day missed.
		assertThat(challenges.status(user.id(), noonOf(base.plusDays(7))).streak()).isZero();
		assertThat(challenges.status(user.id(), noonOf(base.plusDays(2))).streak()).isEqualTo(3);
		assertThat(ChallengeRules.streak(List.of(), base)).isZero();
	}

	// --- security, funnel -----------------------------------------------------------------------------------

	@Test
	void givenGuest_whenReadingAndRecording_thenReadsArePublicAndRecordingNeedsSession() throws Exception {
		question("guest", "free", null);
		mvc.perform(get("/api/challenge/today"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.kind").exists())
			.andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("public")))
			.andExpect(header().doesNotExist("Set-Cookie"));
		mvc.perform(get("/api/challenge/ranking")).andExpect(status().isOk()).andExpect(jsonPath("$.items").isArray());
		mvc.perform(get("/api/challenge/ranking?week=nope")).andExpect(status().isBadRequest());
		mvc.perform(post("/api/challenge/quiz").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"correct\":true}")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/challenge/me")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/admin/challenge").with(signedInAs(existingUser()))).andExpect(status().isForbidden());
	}

	@Test
	void givenImpersonation_whenAnsweringAndViewing_thenNothingRecorded() throws Exception {
		question("imp", "free", null);
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser member = existingUser();
		forceTodayQuiz();
		Cookie acting = mvc.perform(post("/api/admin/people/" + member.id() + "/impersonate").cookie(session(owner))
			.with(xsrf())).andExpect(status().isOk()).andReturn().getResponse().getCookie("SESSION");

		mvc.perform(post("/api/challenge/quiz").cookie(acting)
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"correct\":true}")).andExpect(status().isOk()).andExpect(jsonPath("$.done").value(false));
		mvc.perform(post("/api/funnel/events").cookie(acting)
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"event\":\"challenge_viewed\",\"detail\":\"home\"}")).andExpect(status().isNoContent());
		assertThat(jdbc.queryForObject("select count(*) from daily_challenge_done where user_id = ?", Integer.class,
				member.id())).isZero();
		assertThat(jdbc.queryForObject("select count(*) from funnel_event where user_id = ? and event like 'challenge%'",
				Integer.class, member.id())).isZero();

		// Control: the member's own session records both.
		mvc.perform(post("/api/challenge/quiz").with(signedInAs(member))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"correct\":true}")).andExpect(status().isOk()).andExpect(jsonPath("$.done").value(true));
		mvc.perform(post("/api/funnel/events").with(signedInAs(member))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"event\":\"ranking_viewed\",\"detail\":\"\"}")).andExpect(status().isNoContent());
		assertThat(jdbc.queryForObject("select count(*) from funnel_event where user_id = ? and event in ('challenge_done', 'ranking_viewed')",
				Integer.class, member.id())).isEqualTo(2);
	}

	// --- weekly ranking -------------------------------------------------------------------------------------

	@Test
	void givenWeekOfAnswers_whenRanked_thenScoreBonusTieBreak_everyoneByName_hiddenAndStaffLeftOut() {
		// Given
		question("rank", "free", null);
		LocalDate monday = LocalDate.parse("2032-03-01");
		clearDays(monday.minusDays(1), monday.plusDays(7));
		AppUser early = listedUser();
		AppUser late = listedUser();
		AppUser retry = listedUser();
		AppUser anonymous = existingUser(); // private profile: on the board by name and avatar, without a link
		AppUser admin = existingUser(SystemRole.ADMIN); // staff: never on a board
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser optedOut = existingUser(); // hid from the boards: never on it, still sees its standing
		jdbc.update("update app_user set leaderboard_hidden = true where id = ?", optedOut.id());
		Instant mon = noonOf(monday);
		Instant wed = noonOf(monday.plusDays(2));

		// early and late: right first try on Mon and Wed (1.5 + 1.5 = 3); early reached it first.
		challenges.answerQuiz(early.id(), true, mon);
		challenges.answerQuiz(early.id(), true, wed);
		challenges.answerQuiz(late.id(), true, mon.plusSeconds(10));
		challenges.answerQuiz(late.id(), true, wed.plusSeconds(10));
		// retry: wrong then right on Monday (1 point), nothing else.
		challenges.answerQuiz(retry.id(), false, mon);
		challenges.answerQuiz(retry.id(), true, mon.plusSeconds(5));
		// anonymous: the best listed score of the week (4.5).
		challenges.answerQuiz(anonymous.id(), true, mon.minusSeconds(3600));
		challenges.answerQuiz(anonymous.id(), true, wed.minusSeconds(3600));
		challenges.answerQuiz(anonymous.id(), true, noonOf(monday.plusDays(4)));
		// optedOut: the same 4.5, reached earlier (would rank first), but hidden.
		for (int day : new int[] { 0, 2, 4 }) {
			challenges.answerQuiz(optedOut.id(), true, noonOf(monday.plusDays(day)).minusSeconds(7200));
			challenges.answerQuiz(admin.id(), true, noonOf(monday.plusDays(day)).minusSeconds(7200));
			challenges.answerQuiz(owner.id(), true, noonOf(monday.plusDays(day)).minusSeconds(7200));
		}

		// When
		List<Challenge.RankingRow> rows = challenges.ranking(monday, 20);

		// Then
		assertThat(rows).extracting(Challenge.RankingRow::username)
			.containsExactly(null, username(early), username(late), username(retry));
		assertThat(rows).extracting(Challenge.RankingRow::alias)
			.contains(aliases.of(anonymous.id()));
		assertThat(rows).extracting(Challenge.RankingRow::rank).containsExactly(1, 2, 3, 4);
		assertThat(rows).extracting(Challenge.RankingRow::score).containsExactly(4.5, 3.0, 3.0, 1.0);
		// A private profile shows the short name (given name + family initial); a public one the full name.
		assertThat(rows.getFirst().name()).isEqualTo("User T.");
		assertThat(rows.get(1).name()).isEqualTo("Test User");
		assertThat(rows.getFirst().avatarUrl()).isEqualTo("https://example.com/a.png");
		assertThat(rows.toString()).doesNotContain("@example.com");
		assertThat(rows.getFirst().toString()).doesNotContain(Long.toString(anonymous.id()));

		Challenge.Standing own = challenges.status(optedOut.id(), wed).week();
		assertThat(own.listed()).isFalse();
		assertThat(own.score()).isEqualTo(4.5);
		assertThat(own.rank()).isEqualTo(1);
		Challenge.Standing mine = challenges.status(anonymous.id(), wed).week();
		assertThat(mine.listed()).isTrue();
		assertThat(mine.alias()).isEqualTo(aliases.of(anonymous.id()));
		assertThat(challenges.status(admin.id(), wed).week().listed()).isFalse();
		assertThat(challenges.status(late.id(), wed).week().rank()).isEqualTo(3);
		assertThat(challenges.status(existingUser().id(), wed).week().rank()).isNull();
	}

	@Test
	void givenSundayNightAndMondayMorningInVietnam_whenRanked_thenEachInItsOwnIsoWeek() {
		question("week", "free", null);
		LocalDate monday = LocalDate.parse("2032-05-10");
		clearDays(monday.minusDays(1), monday);
		AppUser user = listedUser();
		// Sun 23:59 in Vietnam is still Sunday (16:59Z); Mon 00:00 there is 17:00Z on Sunday in UTC.
		challenges.answerQuiz(user.id(), true, Instant.parse("2032-05-09T16:59:00Z"));
		challenges.answerQuiz(user.id(), true, Instant.parse("2032-05-09T17:00:00Z"));

		assertThat(ChallengeRules.weekStart(LocalDate.parse("2032-05-16"))).isEqualTo(monday);
		assertThat(challenges.ranking(monday.minusWeeks(1), 20)).extracting(Challenge.RankingRow::username)
			.contains(username(user));
		assertThat(challenges.ranking(monday, 20)).filteredOn(r -> username(user).equals(r.username()))
			.singleElement()
			.satisfies(r -> assertThat(r.days()).isEqualTo(1));
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private String question(String name, String access, String level) {
		String slug = prefix + name;
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_access, level)
				values ('question', ?, ?, ?, 'java-core', 'Java Core', 'epoch', ?, ?, ?)""", slug, "Câu " + name,
				"Question " + name, slug, access, level);
		return slug;
	}

	private void override(String slug, String lang, String column, String value) {
		jdbc.update("insert into content_status (content_type, slug, lang, " + column + ") values ('question', ?, ?, ?)",
				slug, lang, value);
	}

	private void clearDays(LocalDate from, LocalDate to) {
		jdbc.update("delete from daily_challenge where day between ? and ?", from, to);
	}

	/** Today's (Vietnam) challenge becomes a quiz on one of this test's questions, whatever weekday it is. */
	private void forceTodayQuiz() {
		LocalDate today = ChallengeRules.day(Instant.now());
		jdbc.update("""
				insert into daily_challenge (day, kind, item) values (?, 'quiz', ?)
				on conflict (day) do update set kind = 'quiz', item = excluded.item""", today, prefix + "imp");
	}

	private static Instant noonOf(LocalDate day) {
		return day.atTime(12, 0).atZone(ChallengeRules.ZONE).toInstant();
	}

	private AppUser listedUser() {
		AppUser user = existingUser();
		jdbc.update("update app_user set username = ?, profile_public = true where id = ?", username(user), user.id());
		return user;
	}

	private static String username(AppUser user) {
		return "dc" + user.id();
	}

	private Cookie session(AppUser owner) {
		org.springframework.session.Session session = sessions.createSession();
		session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
				new SecurityContextImpl(SessionAuthentication.of(owner.id(), "OWNER")));
		saveSession(session);
		return new Cookie("SESSION",
				Base64.getEncoder().encodeToString(session.getId().getBytes(StandardCharsets.UTF_8)));
	}

	@SuppressWarnings({ "unchecked", "rawtypes" })
	private void saveSession(org.springframework.session.Session session) {
		((org.springframework.session.SessionRepository) sessions).save(session);
	}

}
