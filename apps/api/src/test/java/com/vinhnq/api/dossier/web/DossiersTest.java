package com.vinhnq.api.dossier.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Given members with project dossiers, When they use /api/me/projects, Then each sees and changes only their own
 * (others' ids are a 404), the plan caps creation (1 free, 20 Pro), saves are optimistic (409 with the stored copy),
 * documents stay under 64 KB, and after Pro ends only the newest dossier is editable.
 */
class DossiersTest extends IntegrationTestSupport {

	static final String PROJECTS = "/api/me/projects";

	@Autowired
	JsonMapper json;

	private ResultActions send(AppUser user, MockHttpServletRequestBuilder request, Object body) throws Exception {
		request.with(signedInAs(user)).with(xsrf());
		if (body != null) {
			request.contentType(MediaType.APPLICATION_JSON)
				.content(body instanceof String s ? s : json.writeValueAsString(body));
		}
		return mvc.perform(request);
	}

	private JsonNode read(ResultActions result) throws Exception {
		return json.readTree(result.andReturn().getResponse().getContentAsString());
	}

	private static Map<String, Object> data(Map<String, String> story, Map<String, String> answers) {
		return Map.of("v", 1, "stack", List.of(Map.of("id", "spring-boot", "ver", "3.3.4"), Map.of("id", "kafka")),
				"story", story, "answers", answers);
	}

	private static Map<String, Object> newDossier(String title) {
		return Map.of("title", title, "data", data(Map.of(), Map.of()));
	}

	private long create(AppUser user, String title) throws Exception {
		return read(send(user, post(PROJECTS), newDossier(title)).andExpect(status().isCreated())).get("id").asLong();
	}

	private void makePro(AppUser user) {
		jdbc.update("insert into entitlement (user_id, source, starts_at) values (?, 'MANUAL', now() - interval '1 day')",
				user.id());
	}

	private void endPro(AppUser user) {
		jdbc.update(
				"update entitlement set starts_at = now() - interval '40 days', expires_at = now() - interval '1 day' where user_id = ?",
				user.id());
	}

	private ResultActions save(AppUser user, long id, long baseVersion, Object data) throws Exception {
		return send(user, put(PROJECTS + "/" + id),
				Map.of("baseVersion", baseVersion, "title", "ShopFlow", "data", data, "pitchWords", 198));
	}

	@Test
	void givenFreeMember_whenCreatingASecondDossier_then403DossierLimit() throws Exception {
		AppUser member = existingUser();
		create(member, "ShopFlow");

		send(member, post(PROJECTS), newDossier("Second")).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("dossier_limit"));

		send(member, get(PROJECTS), null).andExpect(status().isOk())
			.andExpect(jsonPath("$.items.length()").value(1))
			.andExpect(jsonPath("$.limit").value(1))
			.andExpect(jsonPath("$.pro").value(false));
	}

	@Test
	void givenProMember_whenCreating_thenUpTo20_andThe21stIs403() throws Exception {
		AppUser member = existingUser();
		makePro(member);
		for (int i = 0; i < 20; i++) {
			create(member, "Project " + i);
		}

		send(member, post(PROJECTS), newDossier("One too many")).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("dossier_limit"));
		send(member, get(PROJECTS), null).andExpect(jsonPath("$.items.length()").value(20))
			.andExpect(jsonPath("$.limit").value(20))
			.andExpect(jsonPath("$.pro").value(true));
	}

	@Test
	void givenDossier_whenSaved_thenSummaryColumnsFollowTheDocument_andListIsNewestFirst() throws Exception {
		AppUser member = existingUser();
		makePro(member);
		long older = create(member, "Older");
		long id = create(member, "ShopFlow");

		save(member, id, 1, data(Map.of("problem", "API đặt hàng", "mine", "Phần đặt hàng", "team", "", "rps", "220"),
				Map.of("spring-boot/ioc-vs-di", "ok", "messaging-kafka/consumer-group", "no",
						"caching-redis/cache-aside", "ok")))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.version").value(2));

		JsonNode list = read(send(member, get(PROJECTS), null).andExpect(status().isOk()));
		JsonNode first = list.get("items").get(0);
		assertThat(first.get("id").asLong()).isEqualTo(id);
		assertThat(list.get("items").get(1).get("id").asLong()).isEqualTo(older);
		assertThat(first.get("storyFilled").asInt()).isEqualTo(3);
		assertThat(first.get("answeredOk").asInt()).isEqualTo(2);
		assertThat(first.get("answeredNo").asInt()).isEqualTo(1);
		assertThat(first.get("pitchWords").asInt()).isEqualTo(198);
		assertThat(first.get("stack").toString()).isEqualTo("[\"spring-boot\",\"kafka\"]");

		send(member, get(PROJECTS + "/" + id), null).andExpect(status().isOk())
			.andExpect(jsonPath("$.data.story.problem").value("API đặt hàng"))
			.andExpect(jsonPath("$.data.stack[0].ver").value("3.3.4"))
			.andExpect(jsonPath("$.version").value(2))
			.andExpect(jsonPath("$.readOnly").value(false));
	}

	@Test
	void givenTwoTabs_whenBothSaveFromTheSameVersion_thenTheSecondGets409WithTheStoredCopy() throws Exception {
		AppUser member = existingUser();
		long id = create(member, "ShopFlow");

		save(member, id, 1, data(Map.of("problem", "tab A"), Map.of())).andExpect(status().isOk());
		save(member, id, 1, data(Map.of("problem", "tab B"), Map.of())).andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("conflict"))
			.andExpect(jsonPath("$.current.version").value(2))
			.andExpect(jsonPath("$.current.data.story.problem").value("tab A"));
	}

	@Test
	void givenDocumentOver64Kb_whenSaved_then413_andMalformedDocumentsAre400() throws Exception {
		AppUser member = existingUser();
		long id = create(member, "ShopFlow");
		Map<String, String> story = new java.util.HashMap<>();
		for (int i = 0; i < 24; i++) {
			story.put("box" + i, "x".repeat(1000));
		}
		Map<String, String> answers = new java.util.HashMap<>();
		for (int i = 0; i < 1000; i++) {
			answers.put("spring-boot/question-number-" + i + "-with-a-rather-long-slug", "ok");
		}

		save(member, id, 1, data(story, answers)).andExpect(status().isContentTooLarge())
			.andExpect(jsonPath("$.error").value("payload_too_large"));
		save(member, id, 1, Map.of("v", 2)).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("invalid_dossier"));
		save(member, id, 1, data(Map.of(), Map.of("spring-boot/x", "maybe"))).andExpect(status().isBadRequest());
		save(member, id, 1, Map.of("v", 1, "stack", List.of(Map.of("id", "<script>")))).andExpect(status().isBadRequest());
		save(member, id, 1, data(Map.of("problem", "y".repeat(1001)), Map.of())).andExpect(status().isBadRequest());
	}

	@Test
	void givenDossierOfA_whenBReadsWritesOrDeletesIt_thenEvery404_andAStillHasIt() throws Exception {
		AppUser a = existingUser();
		AppUser b = existingUser();
		long id = create(a, "A's project");

		send(b, get(PROJECTS + "/" + id), null).andExpect(status().isNotFound());
		save(b, id, 1, data(Map.of("problem", "hijack"), Map.of())).andExpect(status().isNotFound());
		send(b, delete(PROJECTS + "/" + id), null).andExpect(status().isNotFound());
		send(b, get(PROJECTS), null).andExpect(jsonPath("$.items.length()").value(0));

		send(a, get(PROJECTS + "/" + id), null).andExpect(status().isOk())
			.andExpect(jsonPath("$.title").value("A's project"));
	}

	@Test
	void givenProEnded_whenEditing_thenOnlyTheNewestIsEditable_allStayReadable_andNoneCanBeAdded() throws Exception {
		AppUser member = existingUser();
		makePro(member);
		long oldest = create(member, "Oldest");
		long newest = create(member, "Newest");
		endPro(member);

		send(member, get(PROJECTS + "/" + oldest), null).andExpect(status().isOk())
			.andExpect(jsonPath("$.readOnly").value(true));
		save(member, oldest, 1, data(Map.of("problem", "edit"), Map.of())).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("dossier_readonly"));
		save(member, newest, 1, data(Map.of("problem", "edit"), Map.of())).andExpect(status().isOk());
		send(member, post(PROJECTS), newDossier("Third")).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("dossier_limit"));

		JsonNode items = read(send(member, get(PROJECTS), null)).get("items");
		assertThat(items.get(0).get("readOnly").asBoolean()).isFalse();
		assertThat(items.get(1).get("readOnly").asBoolean()).isTrue();

		// Deleting is always allowed; the remaining dossier becomes the newest and editable again.
		send(member, delete(PROJECTS + "/" + newest), null).andExpect(status().isNoContent());
		save(member, oldest, 1, data(Map.of("problem", "edit"), Map.of())).andExpect(status().isOk());
	}

	@Test
	void givenMemberWithDossiers_whenTheAccountIsDeleted_thenTheDossiersGoWithIt() throws Exception {
		AppUser member = existingUser();
		create(member, "ShopFlow");

		jdbc.update("delete from app_user where id = ?", member.id());

		assertThat(jdbc.queryForObject("select count(*) from project_dossier where user_id = ?", Integer.class,
				member.id()))
			.isZero();
	}

	@Test
	void givenBadTitle_whenCreating_then400_andGuestsGet401() throws Exception {
		AppUser member = existingUser();
		send(member, post(PROJECTS), Map.of("title", " ", "data", data(Map.of(), Map.of())))
			.andExpect(status().isBadRequest());
		mvc.perform(get(PROJECTS)).andExpect(status().isUnauthorized());
	}

}
