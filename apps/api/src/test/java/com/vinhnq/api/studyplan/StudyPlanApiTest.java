package com.vinhnq.api.studyplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.leveltest.application.LevelTestService;
import com.vinhnq.api.leveltest.domain.LevelTest.Attempt;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import com.vinhnq.api.leveltest.domain.LevelTest.Status;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.studyplan.application.StudyPlanService;
import com.vinhnq.api.studyplan.domain.StudyPlanRules;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * "Lộ trình ôn cấp tốc" against a real Postgres. Each test seeds questions under its own topic (so the shared catalog
 * of other tests does not change the counts) and its own members.
 */
class StudyPlanApiTest extends IntegrationTestSupport {

	@Autowired
	LevelTestService levelTests;

	private String topic;

	private LocalDate today;

	@BeforeEach
	void seed() {
		topic = "sp-" + UUID.randomUUID().toString().substring(0, 8);
		today = LocalDate.now(StudyPlanService.ZONE);
	}

	// --- generation -----------------------------------------------------------------------------------------

	@Test
	void givenInterviewInTwoDays_whenPlanBuilt_thenItCompressesToTwoDaysOfSixQuestionsEasyFirst() throws Exception {
		for (int i = 0; i < 20; i++) {
			question(topic + "-" + i, i < 8 ? "junior" : i < 15 ? "mid" : "senior", "free", null, i);
		}
		AppUser member = existingUser();

		generate(member, today.plusDays(2), topic).andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.days").value(2))
			.andExpect(jsonPath("$.today").value(1))
			.andExpect(jsonPath("$.plan.length()").value(2))
			.andExpect(jsonPath("$.total").value(2 * StudyPlanRules.QUESTIONS_PER_DAY))
			.andExpect(jsonPath("$.plan[0].items[0].slug").value(topic + "-0"))
			.andExpect(jsonPath("$.plan[0].items[0].level").value("junior"))
			.andExpect(jsonPath("$.plan[1].date").value(today.plusDays(1).toString()));

		generate(member, today.plusDays(10), topic).andExpect(jsonPath("$.days").value(10))
			.andExpect(jsonPath("$.total").value(20));
	}

	@Test
	void givenAFinishedLevelTestWeakInConcurrency_whenPlanBuiltWithoutFocus_thenConcurrencyComesFirst()
			throws Exception {
		String prefix = topic + "-lt-";
		for (LevelTestArea area : LevelTestArea.values()) {
			for (String level : List.of("junior", "mid", "senior")) {
				for (int i = 0; i < 3; i++) {
					quizQuestion(prefix + area.key() + "-" + level + "-" + i, area.topics().getFirst(), level, i % 4);
				}
			}
		}
		AppUser member = existingUser();
		Instant t0 = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		Attempt attempt = levelTests.start(member.id(), "vi", t0);
		while (attempt.current().isPresent()) {
			Item item = attempt.current().get();
			int shown = item.options().indexOf(item.answer());
			int pick = item.area() == LevelTestArea.CONCURRENCY ? (shown + 1) % 4 : shown;
			attempt = levelTests.answer(member.id(), attempt.publicId(), item.position(), pick,
					item.servedAt().plusSeconds(5));
		}
		assertThat(attempt.status()).isEqualTo(Status.DONE);

		String body = generate(member, today.plusDays(1), null).andExpect(status().isOk())
			.andExpect(jsonPath("$.weakTopics[0]").value("concurrency"))
			.andReturn()
			.getResponse()
			.getContentAsString();
		List<String> topics = JsonPath.read(body, "$.plan[0].items[?(@.kind == 'question')].topic");
		assertThat(topics).isNotEmpty();
		assertThat(topics.subList(0, 2)).as("weak topic gets two picks per round, first").containsOnly("concurrency");
	}

	@Test
	void givenHiddenAndScheduledQuestions_whenPlanBuiltOrShownLater_thenTheyNeverShow() throws Exception {
		question(topic + "-a", "junior", "free", null, 1);
		question(topic + "-hidden", "junior", "free", "hidden", 2);
		question(topic + "-b", "junior", "free", null, 3);
		question(topic + "-override", "junior", "free", null, 4);
		jdbc.update("insert into content_status (content_type, slug, lang, status) values ('question', ?, '*', 'hidden')",
				topic + "-override");
		jdbc.update("update content_item set fm_publish_at = now() + interval '3 days' where slug = ?", topic + "-b");
		AppUser member = existingUser();

		generate(member, today.plusDays(3), topic).andExpect(jsonPath("$.total").value(1))
			.andExpect(jsonPath("$.plan[0].items[0].slug").value(topic + "-a"));

		// Hidden after the plan was made: gone from the plan too.
		jdbc.update("insert into content_status (content_type, slug, lang, status) values ('question', ?, 'vi', 'hidden')",
				topic + "-a");
		mvc.perform(get("/api/me/plan").with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.total").value(0));
	}

	@Test
	void givenProQuestions_whenFreeAndProMembersBuildPlans_thenOnlyFreeMembersSeeThemLocked() throws Exception {
		question(topic + "-free", "junior", "free", null, 1);
		question(topic + "-pro", "junior", "pro", null, 2);
		question(topic + "-proonly", "mid", "pro_only", null, 3);

		generate(existingUser(), today.plusDays(5), topic).andExpect(jsonPath("$.pro").value(false))
			.andExpect(jsonPath("$.total").value(3))
			.andExpect(jsonPath("$..items[?(@.slug == '" + topic + "-free')].locked").value(false))
			.andExpect(jsonPath("$..items[?(@.slug == '" + topic + "-pro')].locked").value(true))
			.andExpect(jsonPath("$..items[?(@.slug == '" + topic + "-proonly')].locked").value(true))
			.andExpect(jsonPath("$..items[?(@.slug == '" + topic + "-proonly')].access").value("pro_only"));

		generate(proUser(), today.plusDays(5), topic).andExpect(jsonPath("$.pro").value(true))
			.andExpect(jsonPath("$..items[?(@.locked == true)]").isEmpty());
	}

	@Test
	void givenAnInterviewDateOutOfRange_whenPlanBuilt_thenBadRequest() throws Exception {
		AppUser member = existingUser();
		generate(member, today, topic).andExpect(status().isBadRequest());
		generate(member, today.plusDays(31), topic).andExpect(status().isBadRequest());
		mvc.perform(put("/api/me/plan").with(signedInAs(member)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"interviewDate\":\"" + today.plusDays(3) + "\",\"level\":\"guru\"}"))
			.andExpect(status().isBadRequest());
		mvc.perform(get("/api/me/plan").with(signedInAs(member))).andExpect(status().isNotFound());
	}

	@Test
	void givenNotebookPages_whenPlanBuilt_thenADayStartsWithTheTopicsPageLockedUntilOwned() throws Exception {
		setFlag("notebook", "MEMBER");
		try {
			question(topic + "-a", "junior", "free", null, 1);
			String body = """
					{"interviewDate":"%s","topics":["%s"],"notebooks":[{"topic":"%s","notebook":"java-core","page":"p1"}]}"""
				.formatted(today.plusDays(1), topic, topic);
			mvc.perform(put("/api/me/plan").with(signedInAs(existingUser())).with(xsrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content(body))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.plan[0].items[0].kind").value("notebook"))
				.andExpect(jsonPath("$.plan[0].items[0].notebook").value("java-core"))
				.andExpect(jsonPath("$.plan[0].items[0].page").value("p1"))
				.andExpect(jsonPath("$.plan[0].items[0].locked").value(true));
		}
		finally {
			setFlag("notebook", "OWNER");
		}
	}

	// --- the caller's own questions (the plan made from a job ad) -------------------------------------------

	@Test
	void givenChosenQuestions_whenPlanBuilt_thenExactlyTheseInThisOrderWithoutTheUnknownHiddenAndRepeated()
			throws Exception {
		question(topic + "-a", "junior", "free", null, 1);
		question(topic + "-b", "senior", "pro", null, 2);
		question(topic + "-c", "mid", "free", null, 3);
		question(topic + "-hidden", "junior", "free", "hidden", 4);
		question(topic + "-not-asked", "junior", "free", null, 5);
		AppUser member = existingUser();

		// Junior target, but the senior question was chosen: the list wins over the level.
		choose(member, today.plusDays(2), "junior", topic + "-c", topic + "-b", topic + "-hidden", topic + "-gone",
				topic + "-c", topic + "-a")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.level").value("junior"))
			.andExpect(jsonPath("$.focusTopics[0]").value(topic))
			.andExpect(jsonPath("$.total").value(3))
			.andExpect(jsonPath("$.plan[0].items.length()").value(2))
			.andExpect(jsonPath("$.plan[0].items[0].slug").value(topic + "-c"))
			.andExpect(jsonPath("$.plan[0].items[1].slug").value(topic + "-b"))
			.andExpect(jsonPath("$.plan[0].items[1].locked").value(true))
			.andExpect(jsonPath("$.plan[1].items[0].slug").value(topic + "-a"));
	}

	@Test
	void givenOnlyUnknownOrTooManyOrMalformedQuestions_whenPlanBuilt_thenBadRequestAndTheOldPlanStays()
			throws Exception {
		question(topic + "-a", "junior", "free", null, 1);
		AppUser member = existingUser();
		choose(member, today.plusDays(2), "junior", topic + "-a").andExpect(status().isOk());

		choose(member, today.plusDays(2), "junior", topic + "-gone").andExpect(status().isBadRequest());
		choose(member, today.plusDays(2), "junior", "../etc/passwd").andExpect(status().isBadRequest());
		String[] many = IntStream.rangeClosed(0, StudyPlanRules.MAX_CHOSEN).mapToObj(i -> "q-" + i).toArray(String[]::new);
		choose(member, today.plusDays(2), "junior", many).andExpect(status().isBadRequest());

		mvc.perform(get("/api/me/plan").with(signedInAs(member))).andExpect(jsonPath("$.total").value(1));
	}

	// --- ticks ----------------------------------------------------------------------------------------------

	@Test
	void givenAPlan_whenAnItemIsTicked_thenItStaysDoneAcrossReadsAndRegenerationButNobodyElseCanTickIt()
			throws Exception {
		for (int i = 0; i < 4; i++) {
			question(topic + "-" + i, "junior", "free", null, i);
		}
		AppUser member = existingUser();
		String body = generate(member, today.plusDays(2), topic).andReturn().getResponse().getContentAsString();
		Number id = JsonPath.read(body, "$.plan[0].items[0].id");

		mvc.perform(put("/api/me/plan/items/{id}", id).with(signedInAs(existingUser())).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"done\":true}")).andExpect(status().isNotFound());
		tick(member, id.longValue(), true).andExpect(status().isNoContent());

		mvc.perform(get("/api/me/plan").with(signedInAs(member)))
			.andExpect(jsonPath("$.done").value(1))
			.andExpect(jsonPath("$.plan[0].items[0].done").value(true));
		// A new date rebuilds the plan; the same question keeps its tick.
		generate(member, today.plusDays(6), topic).andExpect(jsonPath("$.days").value(6))
			.andExpect(jsonPath("$.done").value(1))
			.andExpect(jsonPath("$..items[?(@.slug == '" + topic + "-0')].done").value(true));

		String again = mvc.perform(get("/api/me/plan").with(signedInAs(member))).andReturn().getResponse()
			.getContentAsString();
		Number newId = JsonPath.<List<Number>>read(again, "$..items[?(@.slug == '" + topic + "-0')].id").getFirst();
		tick(member, newId.longValue(), false).andExpect(status().isNoContent());
		mvc.perform(get("/api/me/plan").with(signedInAs(member))).andExpect(jsonPath("$.done").value(0));

		mvc.perform(delete("/api/me/plan").with(signedInAs(member)).with(xsrf())).andExpect(status().isNoContent());
		mvc.perform(get("/api/me/plan").with(signedInAs(member))).andExpect(status().isNotFound());
	}

	// --- auth -----------------------------------------------------------------------------------------------

	@Test
	void givenAGuestOrAMissingCsrfToken_whenUsingThePlan_thenRefused() throws Exception {
		mvc.perform(get("/api/me/plan")).andExpect(status().isUnauthorized());
		mvc.perform(put("/api/me/plan").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"interviewDate\":\"" + today.plusDays(3) + "\"}")).andExpect(status().isUnauthorized());
		mvc.perform(put("/api/me/plan").with(signedInAs(existingUser()))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"interviewDate\":\"" + today.plusDays(3) + "\"}")).andExpect(status().isForbidden());
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private ResultActions generate(AppUser user, LocalDate interview, String focusTopic) throws Exception {
		String topics = focusTopic == null ? "" : ",\"topics\":[\"" + focusTopic + "\"]";
		return mvc.perform(put("/api/me/plan").with(signedInAs(user)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"interviewDate\":\"" + interview + "\"" + topics + "}"));
	}

	private ResultActions choose(AppUser user, LocalDate interview, String level, String... slugs) throws Exception {
		String questions = Arrays.stream(slugs).map(slug -> "\"" + slug + "\"").collect(Collectors.joining(","));
		return mvc.perform(put("/api/me/plan").with(signedInAs(user)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"interviewDate\":\"" + interview + "\",\"level\":\"" + level + "\",\"topics\":[\"" + topic
					+ "\"],\"questions\":[" + questions + "]}"));
	}

	private ResultActions tick(AppUser user, long id, boolean done) throws Exception {
		return mvc.perform(put("/api/me/plan/items/{id}", id).with(signedInAs(user)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"done\":" + done + "}"));
	}

	private void question(String slug, String level, String access, String status, int order) {
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_status, fm_access, level, ord)
				values ('question', ?, ?, ?, ?, ?, 'epoch', ?, ?, ?, ?, ?)""", slug, "Câu " + slug, "Question " + slug,
				topic, topic, slug, status, access, level, order);
	}

	private void quizQuestion(String slug, String questionTopic, String level, int answer) {
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_access, level, quiz_answer)
				values ('question', ?, ?, ?, ?, ?, 'epoch', ?, 'free', ?, ?)""", slug, "Câu " + slug, "Question " + slug,
				questionTopic, questionTopic, slug, level, answer);
	}

	private AppUser proUser() {
		AppUser user = existingUser();
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at, note) values (?, 'MANUAL', now(), now() + interval '20 days', 'plan')",
				user.id());
		return user;
	}

}
