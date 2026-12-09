package com.vinhnq.api.leveltest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.leveltest.application.LevelTestService;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.user.domain.AppUser;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.BiFunction;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Free level test against a real Postgres: draw, server-side grading, claim on sign-up, public share, per-IP limit
 * and purge. Each test seeds its own graded questions (slug prefix) in all seven areas and uses its own address.
 */
class LevelTestTest extends IntegrationTestSupport {

	private static final String TOKEN = "test-content-token";

	@Autowired
	LevelTestService levelTests;

	private String prefix;

	private String ip;

	@BeforeEach
	void seed() {
		prefix = "lt-" + UUID.randomUUID().toString().substring(0, 8) + "-";
		ip = "10." + ThreadLocalRandom.current().nextInt(256) + "." + ThreadLocalRandom.current().nextInt(256) + "."
				+ ThreadLocalRandom.current().nextInt(1, 255);
		for (LevelTestArea area : LevelTestArea.values()) {
			for (String level : List.of("junior", "mid", "senior")) {
				for (int i = 0; i < 3; i++) {
					question(area.topics().getFirst(), area.key() + "-" + level + "-" + i, level, i % 4, i == 0 ? "free" : "pro");
				}
			}
		}
	}

	// --- draw -----------------------------------------------------------------------------------------------

	@Test
	void givenGuest_whenStarted_thenFifteenQuestionsWithoutAnswersAndHttpOnlyCookie() throws Exception {
		MvcResult started = mvc.perform(start("vi"))
			.andExpect(status().isCreated())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.items", hasSize(15)))
			.andExpect(jsonPath("$.minutes").value(15))
			.andExpect(jsonPath("$.result").value(nullValue()))
			.andReturn();
		String setCookie = started.getResponse().getHeader("Set-Cookie");
		assertThat(setCookie).startsWith("sr_lt=").contains("HttpOnly", "Path=/api/level-test", "SameSite=Lax");
		String body = started.getResponse().getContentAsString();
		assertThat(body).doesNotContain("answer").doesNotContain("pick");
		List<String> levels = JsonPath.read(body, "$.items[*].level");
		assertThat(levels.subList(0, 5)).containsOnly("junior");
		assertThat(levels.subList(10, 15)).containsOnly("senior");
		List<String> areas = JsonPath.read(body, "$.items[*].area");
		assertThat(areas).containsAll(List.of("java", "concurrency", "jvm", "database", "spring", "messaging", "system-design"));
		assertThat(jdbc.queryForObject("select count(*) from level_test_attempt where public_id = ? and user_id is null",
				Integer.class, (String) JsonPath.read(body, "$.id"))).isEqualTo(1);

		// The web app reads the open questions over the internal API only.
		String id = JsonPath.read(body, "$.id");
		mvc.perform(get("/api/internal/level-test/attempts/{id}/items", id).header("X-Content-Token", TOKEN))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(15)))
			.andExpect(jsonPath("$[0].answer").doesNotExist());
		mvc.perform(get("/api/internal/level-test/attempts/{id}/items", id)).andExpect(status().is4xxClientError());
	}

	// --- grading --------------------------------------------------------------------------------------------

	@Test
	void givenAllRight_whenFinished_thenSeniorHundredAndGuestSeesNoGapReport() throws Exception {
		Cookie cookie = cookie(mvc.perform(start("en")).andReturn());

		mvc.perform(finish(cookie, (slug, answer) -> answer))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.result.correct").value(15))
			.andExpect(jsonPath("$.result.score").value(100))
			.andExpect(jsonPath("$.result.level").value("senior"))
			.andExpect(jsonPath("$.result.weakArea").value(nullValue()))
			.andExpect(jsonPath("$.result.full").value(false))
			.andExpect(jsonPath("$.result.areas", hasSize(0)))
			.andExpect(jsonPath("$.result.missed", hasSize(0)))
			.andExpect(jsonPath("$.items", hasSize(0)));

		// A second finish changes nothing (first grade wins).
		mvc.perform(finish(cookie, (slug, answer) -> null)).andExpect(jsonPath("$.result.score").value(100));
		assertThat(funnelRows("level_test_finished", "senior")).isPositive();
	}

	@Test
	void givenOnlyJuniorRight_whenFinished_thenJuniorWithTheWeakestAreaOnly() throws Exception {
		Cookie cookie = cookie(mvc.perform(start("vi")).andReturn());
		Map<String, String> levels = levelsOf(cookie);

		mvc.perform(finish(cookie, (slug, answer) -> "junior".equals(levels.get(slug)) ? answer : (answer + 1) % 4))
			.andExpect(jsonPath("$.result.correct").value(5))
			.andExpect(jsonPath("$.result.score").value(17))
			.andExpect(jsonPath("$.result.level").value("junior"))
			.andExpect(jsonPath("$.result.weakArea.percent").value(0))
			.andExpect(jsonPath("$.result.areas", hasSize(0)));
	}

	@Test
	void givenJuniorAndMidRight_whenFinished_thenMiddle() throws Exception {
		Cookie cookie = cookie(mvc.perform(start("vi")).andReturn());
		Map<String, String> levels = levelsOf(cookie);

		// Seniors skipped: 15 of 30 weighted = 50%.
		mvc.perform(finish(cookie, (slug, answer) -> "senior".equals(levels.get(slug)) ? null : answer))
			.andExpect(jsonPath("$.result.score").value(50))
			.andExpect(jsonPath("$.result.level").value("middle"));
	}

	// --- claim ----------------------------------------------------------------------------------------------

	@Test
	void givenGuestResult_whenSignedUpAndClaimed_thenFullReportAndFunnelCountsNewSignup() throws Exception {
		Cookie cookie = cookie(mvc.perform(start("vi")).andReturn());
		mvc.perform(finish(cookie, (slug, answer) -> slug.contains("-junior-") ? answer : null)).andExpect(status().isOk());
		// The account is made after the test started (a minute back, whatever the database clock says).
		jdbc.update("update level_test_attempt set started_at = now() - interval '1 minute' where token_hash = encode(sha256(convert_to(?, 'UTF8')), 'hex')",
				cookie.getValue());
		AppUser member = existingUser();

		// Signed in but not claimed yet: still the guest view, with a claim offer.
		mvc.perform(get("/api/level-test/attempts/current").cookie(cookie).with(signedInAs(member)))
			.andExpect(jsonPath("$.result.full").value(false))
			.andExpect(jsonPath("$.result.claimable").value(true));
		// Claiming needs a session.
		mvc.perform(post("/api/level-test/attempts/current/claim").cookie(cookie).with(xsrf()))
			.andExpect(status().isUnauthorized());

		mvc.perform(post("/api/level-test/attempts/current/claim").cookie(cookie).with(signedInAs(member)).with(xsrf()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.result.full").value(true))
			.andExpect(jsonPath("$.result.claimable").value(false))
			.andExpect(jsonPath("$.result.areas", hasSize(7)))
			.andExpect(jsonPath("$.result.missed", hasSize(10)))
			.andExpect(jsonPath("$.result.missed[0].titleVi").value(not(nullValue())))
			.andExpect(jsonPath("$.result.missed[0].skipped").value(true))
			.andExpect(jsonPath("$.result.next", not(hasSize(0))));
		assertThat(jdbc.queryForObject("select user_id from level_test_attempt where token_hash = encode(sha256(convert_to(?, 'UTF8')), 'hex')",
				Long.class, cookie.getValue())).isEqualTo(member.id());
		assertThat(jdbc.queryForObject("select count(*) from funnel_event where event = 'level_test_claimed' and detail = 'new' and user_id = ?",
				Integer.class, member.id())).isEqualTo(1);

		// Without the cookie, on another device: the member's newest attempt, full report.
		mvc.perform(get("/api/level-test/attempts/current").with(signedInAs(member)))
			.andExpect(jsonPath("$.result.full").value(true));
		// Somebody else holding the same cookie cannot take it.
		mvc.perform(post("/api/level-test/attempts/current/claim").cookie(cookie).with(signedInAs(existingUser())).with(xsrf()))
			.andExpect(status().isNotFound());
	}

	@Test
	void givenMember_whenStartedAndFinished_thenFullReportRightAway() throws Exception {
		AppUser member = existingUser();
		Cookie cookie = cookie(mvc.perform(start("vi").with(signedInAs(member))).andReturn());

		mvc.perform(finish(cookie, (slug, answer) -> answer).with(signedInAs(member)))
			.andExpect(jsonPath("$.result.full").value(true))
			.andExpect(jsonPath("$.result.areas", hasSize(7)));
	}

	// --- share ----------------------------------------------------------------------------------------------

	@Test
	void givenFinishedAttempt_whenShared_thenPublicResultHasLevelAndScoreOnly() throws Exception {
		Cookie cookie = cookie(mvc.perform(start("vi")).andReturn());
		// Not finished yet: nothing to share, no public page.
		mvc.perform(post("/api/level-test/attempts/current/share").cookie(cookie).header("CF-Connecting-IP", ip).with(xsrf()))
			.andExpect(status().isConflict());
		String id = JsonPath.read(mvc.perform(get("/api/level-test/attempts/current").cookie(cookie)).andReturn()
			.getResponse().getContentAsString(), "$.id");
		mvc.perform(get("/api/level-test/results/{id}", id)).andExpect(status().isNotFound());

		mvc.perform(finish(cookie, (slug, answer) -> answer)).andExpect(status().isOk());
		mvc.perform(post("/api/level-test/attempts/current/share").cookie(cookie).header("CF-Connecting-IP", ip).with(xsrf()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.id").value(id));

		MvcResult shared = mvc.perform(get("/api/level-test/results/{id}", id))
			.andExpect(status().isOk())
			.andExpect(header().string("Set-Cookie", nullValue()))
			.andExpect(jsonPath("$.level").value("senior"))
			.andExpect(jsonPath("$.correct").value(15))
			.andExpect(jsonPath("$.total").value(15))
			.andExpect(jsonPath("$.score").value(100))
			.andReturn();
		Map<String, Object> body = JsonPath.read(shared.getResponse().getContentAsString(), "$");
		assertThat(body.keySet()).containsExactlyInAnyOrder("id", "lang", "level", "correct", "total", "score", "finishedAt");
		assertThat(shared.getResponse().getContentAsString()).doesNotContain(prefix);
		assertThat(jdbc.queryForObject("select shared_at is not null from level_test_attempt where public_id = ?", Boolean.class, id))
			.isTrue();
		mvc.perform(get("/api/level-test/results/{id}", "nope!")).andExpect(status().isNotFound());
	}

	// --- abuse and retention --------------------------------------------------------------------------------

	@Test
	void givenTenStartsFromOneAddress_whenEleventh_thenRateLimitedButOtherAddressesStillStart() throws Exception {
		for (int i = 0; i < 10; i++) {
			mvc.perform(start("vi")).andExpect(status().isCreated());
		}
		mvc.perform(start("vi")).andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.error").value("rate_limited"));
		ip = "10.255." + ThreadLocalRandom.current().nextInt(256) + ".9";
		mvc.perform(start("vi")).andExpect(status().isCreated());
	}

	@Test
	void givenOldGuestAndClaimedAttempts_whenPurged_thenOnlyUnclaimedGuestsPastThirtyDaysGo() throws Exception {
		String oldGuest = startedId();
		String recentGuest = startedId();
		String oldMember = startedId();
		AppUser member = existingUser();
		jdbc.update("update level_test_attempt set user_id = ? where public_id = ?", member.id(), oldMember);
		Instant old = Instant.now().minus(31, ChronoUnit.DAYS);
		jdbc.update("update level_test_attempt set started_at = ? where public_id in (?, ?)", java.sql.Timestamp.from(old),
				oldGuest, oldMember);

		assertThat(levelTests.purge(Instant.now())).isGreaterThanOrEqualTo(1);

		assertThat(exists(oldGuest)).isFalse();
		assertThat(exists(recentGuest)).isTrue();
		assertThat(exists(oldMember)).isTrue();
		assertThat(jdbc.queryForObject("select count(*) from level_test_item i where not exists "
				+ "(select 1 from level_test_attempt a where a.id = i.attempt_id)", Integer.class)).isZero();
	}

	// --- catalog --------------------------------------------------------------------------------------------

	@Test
	void givenCatalogPush_whenQuestionsCarryQuizAnswers_thenOnlyValidAnswersAreStored() throws Exception {
		String good = prefix + "push-good";
		String bad = prefix + "push-bad";
		String body = """
				{"hash":"%s","items":[
				 {"type":"question","slug":"%s","titleVi":"A","titleEn":"A","group":"jvm","groupLabel":"JVM","featured":false,"level":"mid","quiz":2},
				 {"type":"question","slug":"%s","titleVi":"B","titleEn":"B","group":"jvm","groupLabel":"JVM","featured":false,"level":"mid","quiz":7}]}
				""".formatted(UUID.randomUUID().toString().replace("-", ""), good, bad);
		mvc.perform(put("/api/internal/content/catalog").header("X-Content-Token", TOKEN)
			.contentType(MediaType.APPLICATION_JSON)
			.content(body)).andExpect(status().isOk());

		assertThat(jdbc.queryForObject("select quiz_answer from content_item where slug = ?", Integer.class, good)).isEqualTo(2);
		assertThat(jdbc.queryForObject("select quiz_answer from content_item where slug = ?", Integer.class, bad)).isNull();
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private MockHttpServletRequestBuilder start(String lang) {
		return post("/api/level-test/attempts").header("CF-Connecting-IP", ip)
			.header("User-Agent", "JUnit")
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"lang\":\"" + lang + "\"}")
			.with(xsrf());
	}

	/** Finishes with {@code choose(slug, right option)} as the pick of each drawn question (null = skip). */
	private MockHttpServletRequestBuilder finish(Cookie cookie, BiFunction<String, Integer, Integer> choose) {
		Map<String, Integer> answers = new HashMap<>();
		jdbc.query("""
				select i.slug, i.answer from level_test_item i join level_test_attempt a on a.id = i.attempt_id
				where a.token_hash = encode(sha256(convert_to(?, 'UTF8')), 'hex')""",
				rs -> {
					answers.put(rs.getString(1), rs.getInt(2));
				}, cookie.getValue());
		List<String> picks = new ArrayList<>();
		answers.forEach((slug, answer) -> {
			Integer pick = choose.apply(slug, answer);
			picks.add("{\"slug\":\"" + slug + "\",\"pick\":" + pick + "}");
		});
		return post("/api/level-test/attempts/current/finish").cookie(cookie)
			.header("CF-Connecting-IP", ip)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"seconds\":321,\"answers\":[" + String.join(",", picks) + "]}")
			.with(xsrf());
	}

	private Map<String, String> levelsOf(Cookie cookie) throws Exception {
		String body = mvc.perform(get("/api/level-test/attempts/current").cookie(cookie)).andReturn().getResponse()
			.getContentAsString();
		List<String> slugs = JsonPath.read(body, "$.items[*].slug");
		List<String> levels = JsonPath.read(body, "$.items[*].level");
		Map<String, String> bySlug = new HashMap<>();
		for (int i = 0; i < slugs.size(); i++) {
			bySlug.put(slugs.get(i), levels.get(i));
		}
		return bySlug;
	}

	private String startedId() throws Exception {
		return JsonPath.read(mvc.perform(start("vi")).andReturn().getResponse().getContentAsString(), "$.id");
	}

	private boolean exists(String publicId) {
		return jdbc.queryForObject("select exists (select 1 from level_test_attempt where public_id = ?)", Boolean.class,
				publicId);
	}

	private int funnelRows(String event, String detail) {
		return jdbc.queryForObject("select count(*) from funnel_event where event = ? and detail = ?", Integer.class,
				event, detail);
	}

	private static Cookie cookie(MvcResult result) {
		String header = result.getResponse().getHeader("Set-Cookie");
		assertThat(header).as("attempt cookie").startsWith("sr_lt=");
		return new Cookie("sr_lt", header.substring("sr_lt=".length(), header.indexOf(';')));
	}

	private void question(String topic, String name, String level, int answer, String access) {
		String slug = prefix + name;
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_access, level, quiz_answer)
				values ('question', ?, ?, ?, ?, ?, 'epoch', ?, ?, ?, ?)""", slug, "Câu " + name, "Question " + name, topic,
				topic, slug, access, level, answer);
	}

}
