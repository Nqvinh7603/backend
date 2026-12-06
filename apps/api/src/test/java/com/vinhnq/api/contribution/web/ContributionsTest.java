package com.vinhnq.api.contribution.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class ContributionsTest extends IntegrationTestSupport {

	private AppUser member;

	private String slug;

	@BeforeEach
	void setUp() {
		member = users.upsert(new GoogleProfile(UUID.randomUUID().toString(), uniqueEmail(), "Vinh Nguyen Quang",
				null, true));
		slug = "jvm/gc-" + UUID.randomUUID().toString().substring(0, 8);
	}

	@Test
	void givenMember_whenSubmittingQuestion_then201Pending() throws Exception {
		submit(member, question("What is a safepoint?")).andExpect(status().isCreated())
			.andExpect(jsonPath("$.id").isNotEmpty())
			.andExpect(jsonPath("$.status").value("PENDING"))
			.andExpect(jsonPath("$.type").value("QUESTION"))
			.andExpect(jsonPath("$.level").value("senior"));
	}

	@Test
	void givenMember_whenSubmittingFeedbackWithoutPost_then201() throws Exception {
		submit(member, "{\"type\":\"FEEDBACK\",\"locale\":\"en\",\"title\":\"Typo\",\"body\":\"In section 2\"}")
			.andExpect(status().isCreated());
	}

	@Test
	void givenInvalidPayloads_whenSubmitting_then400() throws Exception {
		submit(member, "{\"type\":\"FEEDBACK\",\"locale\":\"en\",\"title\":\"T\",\"body\":\"B\",\"level\":\"mid\"}")
			.andExpect(status().isBadRequest());
		submit(member, "{\"type\":\"QUESTION\",\"locale\":\"fr\",\"title\":\"T\",\"body\":\"B\"}")
			.andExpect(status().isBadRequest());
		submit(member, "{\"type\":\"QUESTION\",\"locale\":\"vi\",\"title\":\"\",\"body\":\"B\"}")
			.andExpect(status().isBadRequest());
		submit(member, "{\"type\":\"QUESTION\",\"locale\":\"vi\",\"title\":\"" + "x".repeat(201) + "\",\"body\":\"B\"}")
			.andExpect(status().isBadRequest());
		submit(member, "{\"type\":\"QUESTION\",\"locale\":\"vi\",\"title\":\"T\",\"body\":\"" + "x".repeat(8001)
				+ "\"}")
			.andExpect(status().isBadRequest());
		submit(member, "{\"type\":\"QUESTION\",\"locale\":\"vi\",\"title\":\"T\",\"body\":\"B\",\"level\":\"guru\"}")
			.andExpect(status().isBadRequest());
	}

	@Test
	void givenTenSubmissionsInLast24h_whenSubmittingEleventh_then429() throws Exception {
		for (int i = 0; i < 10; i++) {
			submit(member, question("Q" + i)).andExpect(status().isCreated());
		}

		submit(member, question("Q10")).andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.status").value(429));
	}

	@Test
	void givenOldSubmissions_whenOutside24hWindow_thenTheyDoNotCount() throws Exception {
		for (int i = 0; i < 10; i++) {
			submit(member, question("Q" + i)).andExpect(status().isCreated());
		}
		jdbc.update("update contribution set created_at = now() - interval '25 hours' where author_id = ?",
				member.id());

		submit(member, question("fresh")).andExpect(status().isCreated());
	}

	@Test
	void givenAnonymous_whenSubmitting_then401() throws Exception {
		mvc.perform(post("/api/contributions").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(question("x"))).andExpect(status().isUnauthorized());
	}

	@Test
	void givenMember_whenReviewing_then403() throws Exception {
		String id = idOf(submit(member, question("Q")));

		review(member, id, "ACCEPTED", null).andExpect(status().isForbidden());
	}

	@Test
	void givenEditorAccepts_whenPublicListsQuestionsForPost_thenItAppearsWithFirstNameOnly() throws Exception {
		String id = idOf(submit(member, question("What is a safepoint?")));
		AppUser editor = existingUser(SystemRole.EDITOR);

		review(editor, id, "ACCEPTED", "Great one").andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("ACCEPTED"));

		mvc.perform(get("/api/questions").param("postSlug", slug).param("locale", "vi"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(1)))
			.andExpect(jsonPath("$[0].id").value(id))
			.andExpect(jsonPath("$[0].title").value("What is a safepoint?"))
			.andExpect(jsonPath("$[0].answer").value("A point where threads can be paused"))
			.andExpect(jsonPath("$[0].level").value("senior"))
			.andExpect(jsonPath("$[0].authorName").value("Vinh"))
			.andExpect(jsonPath("$[0].acceptedAt").isNotEmpty());
		assertThat(auditRows("contribution.review", "contribution:" + id)).isEqualTo(1);
	}

	@Test
	void givenPendingAndRejectedQuestions_whenPublicLists_thenNeitherIsShown() throws Exception {
		idOf(submit(member, question("Pending one")));
		String rejected = idOf(submit(member, question("Rejected one")));
		review(existingUser(SystemRole.EDITOR), rejected, "REJECTED", "Duplicate").andExpect(status().isOk());

		mvc.perform(get("/api/questions").param("postSlug", slug)).andExpect(jsonPath("$", hasSize(0)));
	}

	@Test
	void givenAcceptedFeedback_whenPublicLists_thenNotShown() throws Exception {
		String id = idOf(submit(member, "{\"type\":\"FEEDBACK\",\"postSlug\":\"" + slug
				+ "\",\"locale\":\"vi\",\"title\":\"T\",\"body\":\"B\"}"));
		review(existingUser(SystemRole.EDITOR), id, "ACCEPTED", null).andExpect(status().isOk());

		mvc.perform(get("/api/questions").param("postSlug", slug)).andExpect(jsonPath("$", hasSize(0)));
	}

	@Test
	void givenReviewedContribution_whenReviewedAgain_then409() throws Exception {
		String id = idOf(submit(member, question("Q")));
		AppUser editor = existingUser(SystemRole.EDITOR);
		review(editor, id, "REJECTED", null).andExpect(status().isOk());

		review(editor, id, "ACCEPTED", null).andExpect(status().isConflict());
	}

	@Test
	void givenReviewToPending_whenPatching_then400() throws Exception {
		String id = idOf(submit(member, question("Q")));

		review(existingUser(SystemRole.EDITOR), id, "PENDING", null).andExpect(status().isBadRequest());
	}

	@Test
	void givenRejectedWithNote_whenAuthorListsMine_thenSeesStatusAndNoteNewestFirst() throws Exception {
		String first = idOf(submit(member, question("First")));
		String second = idOf(submit(member, question("Second")));
		review(existingUser(SystemRole.ADMIN), first, "REJECTED", "Already covered in the post").andExpect(status().isOk());

		mvc.perform(get("/api/contributions/mine").with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(2)))
			.andExpect(jsonPath("$[0].id").value(second))
			.andExpect(jsonPath("$[1].id").value(first))
			.andExpect(jsonPath("$[1].status").value("REJECTED"))
			.andExpect(jsonPath("$[1].reviewNote").value("Already covered in the post"));
	}

	@Test
	void givenQueue_whenEditorFiltersByStatusAndType_thenOnlyMatching() throws Exception {
		String id = idOf(submit(member, question("Queue me")));

		String body = mvc.perform(get("/api/admin/contributions").with(signedInAs(existingUser(SystemRole.EDITOR)))
			.param("status", "PENDING")
			.param("type", "QUESTION"))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(JsonPath.<java.util.List<String>>read(body, "$.items[*].id")).contains(id);
		assertThat(JsonPath.<java.util.List<String>>read(body, "$.items[*].status")).containsOnly("PENDING");
		assertThat(JsonPath.<java.util.List<Object>>read(body, "$.items[?(@.id == '" + id + "')].authorId"))
			.containsExactly(Math.toIntExact(member.id()));
		assertThat(JsonPath.<java.util.List<String>>read(body, "$.items[?(@.id == '" + id + "')].authorName"))
			.containsExactly("Vinh Nguyen Quang");
		assertThat(JsonPath.<java.util.List<String>>read(body, "$.items[?(@.id == '" + id + "')].authorEmail"))
			.containsExactly(member.email());
	}

	@Test
	void givenEveryStatus_whenEditorListsWithoutStatus_thenPendingPinnedFirst() throws Exception {
		AppUser editor = existingUser(SystemRole.EDITOR);
		String accepted = idOf(submit(member, question("Accepted one")));
		review(editor, accepted, "ACCEPTED", null).andExpect(status().isOk());
		String pending = idOf(submit(member, question("Pending one")));
		String rejected = idOf(submit(member, question("Rejected one")));
		review(editor, rejected, "REJECTED", null).andExpect(status().isOk());

		java.util.List<String> ids = new java.util.ArrayList<>();
		java.util.List<String> statuses = new java.util.ArrayList<>();
		for (int page = 0; page < 500; page++) {
			String body = mvc.perform(get("/api/admin/contributions").param("page", String.valueOf(page))
				.with(signedInAs(editor))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
			java.util.List<String> pageIds = JsonPath.read(body, "$.items[*].id");
			if (pageIds.isEmpty()) {
				break;
			}
			ids.addAll(pageIds);
			statuses.addAll(JsonPath.read(body, "$.items[*].status"));
		}

		assertThat(ids).doesNotHaveDuplicates().contains(accepted, pending, rejected);
		assertThat(ids.indexOf(pending)).isLessThan(ids.indexOf(rejected));
		assertThat(ids.indexOf(rejected)).isLessThan(ids.indexOf(accepted));
		int firstDone = statuses.indexOf(statuses.stream().filter(s -> !s.equals("PENDING")).findFirst().orElse("PENDING"));
		assertThat(statuses.subList(firstDone, statuses.size())).doesNotContain("PENDING");
	}

	private String question(String title) {
		return "{\"type\":\"QUESTION\",\"postSlug\":\"" + slug + "\",\"locale\":\"vi\",\"title\":\"" + title
				+ "\",\"body\":\"Explain it\",\"level\":\"senior\",\"answer\":\"A point where threads can be paused\"}";
	}

	private ResultActions submit(AppUser author, String json) throws Exception {
		return mvc.perform(post("/api/contributions").with(signedInAs(author))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private ResultActions review(AppUser reviewer, String id, String status, String note) throws Exception {
		String json = note == null ? "{\"status\":\"" + status + "\"}"
				: "{\"status\":\"" + status + "\",\"note\":\"" + note + "\"}";
		return mvc.perform(patch("/api/admin/contributions/" + id).with(signedInAs(reviewer))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private static String idOf(ResultActions created) throws Exception {
		return JsonPath.read(created.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),
				"$.id");
	}

}
