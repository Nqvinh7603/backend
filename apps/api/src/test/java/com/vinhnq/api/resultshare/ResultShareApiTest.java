package com.vinhnq.api.resultshare;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.aiinterview.application.GradingModel;
import com.vinhnq.api.aiinterview.domain.ModelReply;
import com.vinhnq.api.aiinterview.domain.TokenUsage;
import com.vinhnq.api.leveltest.application.LevelTestService;
import com.vinhnq.api.leveltest.domain.LevelTest.Attempt;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.resultshare.application.ResultShareService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Result cards (/s/&lt;id&gt;) through the real security chain and Postgres, Claude stubbed. Given a graded answer or a
 * finished level test, when the member shares it, then anyone can read a card with the score and nothing personal.
 * Each test seeds its own questions (unique prefix) and members.
 */
class ResultShareApiTest extends IntegrationTestSupport {

	private static final String SECRET_ANSWER = "Cau tra loi rieng tu cua toi ve WAL";

	private static final String GOOD = """
			{"score": 8, "verdict": "pass", "covered": ["Nói đúng WAL ghi trước khi commit", "Biết fsync", "Thứ ba"],
			 "missing": ["undo log"], "mistakes": [], "better_answer": "ACID là...", "follow_up": "Tắt fsync thì sao?"}""";

	@MockitoBean
	GradingModel model;

	@Autowired
	LevelTestService levelTests;

	private String prefix;

	@BeforeEach
	void stubAndSeed() {
		when(model.configured()).thenReturn(true);
		when(model.grade(any(), anyString())).thenReturn(new ModelReply(ModelReply.Outcome.OK, GOOD,
				new TokenUsage(2_000, 1_500, 0, 1_000), null, "claude-opus-5-5"));
		prefix = "rs-" + UUID.randomUUID().toString().substring(0, 8);
	}

	@AfterEach
	void resetGlobalAiState() {
		jdbc.update("delete from ai_call");
		jdbc.update("delete from ai_spend_month");
	}

	// --- AI grade -------------------------------------------------------------------------------------------

	@Test
	void givenAGradedAnswer_whenShared_thenAGuestReadsScoreTitleAndTwoStrengthsWithoutAnswerEmailOrName()
			throws Exception {
		AppUser member = gradedMember();
		String session = gradeQuestion(member);

		String created = share(member, aiBody(session, 0, false)).andExpect(status().isCreated())
			.andExpect(jsonPath("$.kind").value("ai_grade"))
			.andReturn()
			.getResponse()
			.getContentAsString();
		String id = JsonPath.read(created, "$.id");
		assertThat(id).matches("[a-z0-9]{16}");

		String body = mvc.perform(get("/api/shares/{id}", id))
			.andExpect(status().isOk())
			.andExpect(header().string("Set-Cookie", nullValue()))
			.andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("public")))
			.andExpect(jsonPath("$.aiGrade.score").value(8))
			.andExpect(jsonPath("$.aiGrade.passed").value(true))
			.andExpect(jsonPath("$.aiGrade.slug").value(prefix + "-q"))
			.andExpect(jsonPath("$.aiGrade.topic").value(prefix))
			.andExpect(jsonPath("$.aiGrade.title").value("Câu " + prefix + "-q"))
			.andExpect(jsonPath("$.aiGrade.strengths", hasSize(2)))
			.andExpect(jsonPath("$.displayName").value(nullValue()))
			.andExpect(jsonPath("$.levelTest").value(nullValue()))
			.andReturn()
			.getResponse()
			.getContentAsString();
		Map<String, Object> fields = JsonPath.read(body, "$");
		assertThat(fields.keySet()).containsExactlyInAnyOrder("id", "kind", "lang", "displayName", "createdAt",
				"aiGrade", "levelTest");
		assertThat(body).doesNotContain(SECRET_ANSWER, member.email(), member.name(), session, "undo log",
				"\"userId\"", String.valueOf(member.id()) + ",");
		assertThat(funnelRows(member.id(), "share_created")).isEqualTo(1);
	}

	@Test
	void givenTheSameResultSharedTwice_whenSharedAgain_thenTheSameCardAndOneFunnelRow() throws Exception {
		AppUser member = gradedMember();
		String session = gradeQuestion(member);
		String first = JsonPath.read(share(member, aiBody(session, 0, false)).andReturn().getResponse().getContentAsString(),
				"$.id");
		share(member, aiBody(session, 0, false)).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(first));
		assertThat(funnelRows(member.id(), "share_created")).isEqualTo(1);
	}

	@Test
	void givenOptIn_whenShared_thenOnlyTheShortNameIsShown() throws Exception {
		AppUser member = gradedMember();
		jdbc.update("update app_user set name = 'Nguyễn Phương Duy' where id = ?", member.id());
		String session = gradeQuestion(member);
		share(member, aiBody(session, 0, true)).andExpect(status().isCreated())
			.andExpect(jsonPath("$.displayName").value("Duy N."));
	}

	@Test
	void givenSomeoneElsesSessionOrAnUnansweredOne_whenShared_then404Or409() throws Exception {
		AppUser owner = gradedMember();
		AppUser other = existingUser();
		String session = gradeQuestion(owner);
		share(other, aiBody(session, 0, false)).andExpect(status().isNotFound());
		share(owner, aiBody(session, 5, false)).andExpect(status().isNotFound());
		share(owner, "{\"kind\":\"nope\"}").andExpect(status().isBadRequest());
		mvc.perform(post("/api/shares").with(xsrf()).contentType(MediaType.APPLICATION_JSON).content(aiBody(session, 0, false)))
			.andExpect(status().isUnauthorized());
		mvc.perform(get("/api/shares/{id}", "aaaaaaaaaaaaaaaa")).andExpect(status().isNotFound());
		mvc.perform(get("/api/shares/{id}", "1")).andExpect(status().isNotFound());
	}

	@Test
	void givenTheHourlyLimitReached_whenSharingANewResult_then429WithRetryAfter() throws Exception {
		AppUser member = gradedMember();
		String session = gradeQuestion(member);
		for (int i = 0; i < ResultShareService.MAX_PER_HOUR; i++) {
			jdbc.update("""
					insert into result_share (id, user_id, kind, source_ref, lang, payload)
					values (?, ?, 'AI_GRADE', ?, 'vi', '{}'::jsonb)""", ("lim" + UUID.randomUUID()).replace("-", "").substring(0, 16),
					member.id(), "seed-" + i);
		}
		share(member, aiBody(session, 0, false)).andExpect(status().isTooManyRequests())
			.andExpect(header().exists("Retry-After"))
			.andExpect(jsonPath("$.error").value("rate_limited"));
	}

	@Test
	void givenAShareViewReported_whenTheProxyCalls_thenOneGuestShareViewedRow() throws Exception {
		AppUser member = gradedMember();
		String id = JsonPath.read(share(member, aiBody(gradeQuestion(member), 0, false)).andReturn()
			.getResponse()
			.getContentAsString(), "$.id");
		String guest = "{\"guest\":\"203.0.113.9\\n" + prefix + "\"}";
		mvc.perform(post("/api/internal/shares/{id}/view", id).contentType(MediaType.APPLICATION_JSON).content(guest))
			.andExpect(status().isUnauthorized());
		int before = guestRows("share_viewed");
		mvc.perform(post("/api/internal/shares/{id}/view", id).header("X-Content-Token", "test-content-token")
			.contentType(MediaType.APPLICATION_JSON)
			.content(guest)).andExpect(status().isNoContent());
		assertThat(guestRows("share_viewed")).isEqualTo(before + 1);
	}

	// --- delete ---------------------------------------------------------------------------------------------

	@Test
	void givenMyCard_whenIDeleteIt_thenTheCardIsGoneWithNothingLeftAndICanShareAgain() throws Exception {
		AppUser member = gradedMember();
		jdbc.update("update app_user set name = 'Nguyễn Phương Duy' where id = ?", member.id());
		String session = gradeQuestion(member);
		String id = JsonPath.read(share(member, aiBody(session, 0, true)).andReturn().getResponse().getContentAsString(),
				"$.id");
		mvc.perform(get("/api/shares/{id}/mine", id).with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.mine").value(true));

		mvc.perform(delete("/api/shares/{id}", id).with(signedInAs(member)).with(xsrf()))
			.andExpect(status().isNoContent());

		String gone = mvc.perform(get("/api/shares/{id}", id))
			.andExpect(status().isGone())
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(gone).doesNotContain("Duy", prefix);
		assertThat(jdbc.queryForObject("select payload::text from result_share where id = ?", String.class, id))
			.isEqualTo("{}");
		mvc.perform(get("/api/shares/{id}/mine", id).with(signedInAs(member))).andExpect(jsonPath("$.mine").value(false));
		mvc.perform(delete("/api/shares/{id}", id).with(signedInAs(member)).with(xsrf()))
			.andExpect(status().isNotFound());
		String again = JsonPath.read(share(member, aiBody(session, 0, true)).andExpect(status().isCreated())
			.andReturn()
			.getResponse()
			.getContentAsString(), "$.id");
		assertThat(again).isNotEqualTo(id);
	}

	@Test
	void givenSomeoneElsesCard_whenDeletedByAnotherMemberOrAGuest_then404Or401AndTheCardStays() throws Exception {
		AppUser owner = gradedMember();
		AppUser other = existingUser();
		String id = JsonPath.read(share(owner, aiBody(gradeQuestion(owner), 0, false)).andReturn()
			.getResponse()
			.getContentAsString(), "$.id");
		mvc.perform(get("/api/shares/{id}/mine", id).with(signedInAs(other))).andExpect(jsonPath("$.mine").value(false));
		mvc.perform(delete("/api/shares/{id}", id).with(signedInAs(other)).with(xsrf()))
			.andExpect(status().isNotFound());
		mvc.perform(delete("/api/shares/{id}", id).with(xsrf())).andExpect(status().isUnauthorized());
		mvc.perform(delete("/api/shares/{id}", "aaaaaaaaaaaaaaaa").with(signedInAs(other)).with(xsrf()))
			.andExpect(status().isNotFound());
		mvc.perform(get("/api/shares/{id}", id)).andExpect(status().isOk());
	}

	// --- level test -----------------------------------------------------------------------------------------

	@Test
	void givenAFinishedFreeLevelTest_whenShared_thenLevelScoreAndWeakAreaOnlyNoQuestions() throws Exception {
		seedLevelQuestions();
		AppUser member = existingUser();
		Attempt open = levelTests.start(member.id(), "vi", Instant.now().truncatedTo(ChronoUnit.SECONDS));
		share(member, levelBody(open.publicId())).andExpect(status().isConflict());
		Attempt done = finish(open);

		String created = share(member, levelBody(done.publicId())).andExpect(status().isCreated())
			.andReturn()
			.getResponse()
			.getContentAsString();
		String id = JsonPath.read(created, "$.id");
		assertThat(id).isNotEqualTo(done.publicId());
		String body = mvc.perform(get("/api/shares/{id}", id))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.kind").value("level_test"))
			.andExpect(jsonPath("$.levelTest.level").value(done.level().key()))
			.andExpect(jsonPath("$.levelTest.score").value(done.score()))
			.andExpect(jsonPath("$.levelTest.areas", hasSize(0)))
			.andExpect(jsonPath("$.aiGrade").value(nullValue()))
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(body).doesNotContain(prefix, member.email());
		share(existingUser(), levelBody(done.publicId())).andExpect(status().isNotFound());
	}

	@Test
	void givenAFinishedProLevelTest_whenShared_thenEveryAreaScore() throws Exception {
		seedLevelQuestions();
		AppUser pro = existingUser();
		jdbc.update("insert into entitlement (user_id, source, note) values (?, 'MANUAL', 'test')", pro.id());
		Attempt coding = roundOne(levelTests.start(pro.id(), "vi", Instant.now().truncatedTo(ChronoUnit.SECONDS)));
		Attempt done = levelTests.finishCode(pro.id(), coding.publicId(), "class Main {}",
				coding.mcqFinishedAt().plusSeconds(30));
		share(pro, levelBody(done.publicId())).andExpect(status().isCreated())
			.andExpect(jsonPath("$.levelTest.areas", hasSize(LevelTestArea.values().length)))
			.andExpect(jsonPath("$.levelTest.areas[0].percent").isNumber());
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private AppUser gradedMember() {
		setFlag("ai_interview", "MEMBER");
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_access, level)
				values ('question', ?, ?, ?, ?, ?, 'epoch', ?, 'free', 'junior')
				on conflict do nothing""", prefix + "-q", "Câu " + prefix + "-q", "Question " + prefix + "-q", prefix,
				prefix, prefix + "-q");
		jdbc.update("insert into content_reference (slug, lang, hash, body) values (?, 'vi', 'h', ?) on conflict do nothing",
				prefix + "-q", "Reference of " + prefix);
		return existingUser();
	}

	private String gradeQuestion(AppUser user) throws Exception {
		String body = mvc.perform(post("/api/ai-interview/questions/" + prefix + "-q/answer").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"lang\":\"vi\",\"answer\":\"" + SECRET_ANSWER + "\"}"))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		return JsonPath.read(body, "$.id");
	}

	private ResultActions share(AppUser user, String body) throws Exception {
		return mvc.perform(post("/api/shares").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body));
	}

	private static String aiBody(String session, int position, boolean showName) {
		return "{\"kind\":\"ai_grade\",\"session\":\"" + session + "\",\"position\":" + position + ",\"showName\":"
				+ showName + "}";
	}

	private static String levelBody(String attempt) {
		return "{\"kind\":\"level_test\",\"attempt\":\"" + attempt + "\"}";
	}

	private void seedLevelQuestions() {
		for (LevelTestArea area : LevelTestArea.values()) {
			for (String level : List.of("junior", "mid", "senior")) {
				for (int i = 0; i < 3; i++) {
					String slug = prefix + "-" + area.key() + "-" + level + "-" + i;
					jdbc.update("""
							insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label,
							    sort_date, sort_title, fm_access, level, quiz_answer)
							values ('question', ?, ?, ?, ?, ?, 'epoch', ?, 'free', ?, ?)""", slug, "Câu " + slug,
							"Question " + slug, area.topics().getFirst(), area.topics().getFirst(), slug, level, i % 4);
				}
			}
		}
	}

	private Attempt roundOne(Attempt attempt) {
		Attempt current = attempt;
		while (current.current().isPresent()) {
			Item item = current.current().get();
			current = levelTests.answer(current.userId(), current.publicId(), item.position(),
					item.options().indexOf(item.answer()), item.servedAt().plusSeconds(10));
		}
		return current;
	}

	private Attempt finish(Attempt attempt) {
		Attempt done = roundOne(attempt);
		assertThat(done.finished()).isTrue();
		return done;
	}

	private int funnelRows(long userId, String event) {
		return jdbc.queryForObject("select count(*) from funnel_event where user_id = ? and event = ?", Integer.class,
				userId, event);
	}

	private int guestRows(String event) {
		return jdbc.queryForObject("select count(*) from funnel_event where user_id is null and event = ?",
				Integer.class, event);
	}

}
