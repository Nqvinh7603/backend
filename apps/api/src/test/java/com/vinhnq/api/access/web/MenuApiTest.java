package com.vinhnq.api.access.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** The sidebar menu from the API: filtered per visitor, edited by menu.manage only, audited. */
class MenuApiTest extends IntegrationTestSupport {

	/** The five shown entries (V101), then the hidden ones. */
	private static final List<String> MAIN = List.of("roadmap", "exercises", "interview", "posts", "pro", "course",
			"level-test", "mentor", "today", "notebook", "simulations", "resources", "vocab");

	private static final String HIDDEN = "('course', 'level-test', 'mentor', 'today', 'notebook', 'simulations', "
			+ "'resources', 'vocab', 'invite', 'contributions', 'leaderboard')";

	/** Back to the menu after V101: it is global state. */
	@AfterEach
	void resetMenu() {
		jdbc.update("update menu_item set visible = key not in " + HIDDEN + ", badge = case when key in ('plan', 'mentor', 'course') then 'NEW' end, "
				+ "audience = case when key in ('plan', 'garden') then 'MEMBER' else 'EVERYONE' end, required_permission = null, "
				+ "required_flag = case key when 'level-test' then 'level_test' when 'notebook' then 'notebook' when 'course' then 'course' when 'garden' then 'pet_garden' end");
		for (int i = 0; i < MAIN.size(); i++) {
			jdbc.update("update menu_item set sort_order = ? where key = ?", (i + 1) * 10, MAIN.get(i));
		}
		clearCaches();
	}

	@Test
	void givenAGuest_whenReadingTheMenu_thenTheShortMenuInOrderWithoutUnreleasedOrHiddenItems() throws Exception {
		String body = mvc.perform(get("/api/menu"))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andReturn()
			.getResponse()
			.getContentAsString();
		List<String> main = JsonPath.read(body, "$.items[?(@.group == 'main')].key");
		assertThat(main).containsExactly("roadmap", "exercises", "interview", "posts", "pro");
		assertThat(JsonPath.<List<String>>read(body, "$.items[?(@.group == 'mine')].key")).contains("progress")
			.doesNotContain("leaderboard", "invite", "contributions");
		assertThat(JsonPath.<List<String>>read(body, "$.items[?(@.key == 'exercises')].path"))
			.containsExactly("/practice/");
	}

	@Test
	void givenIncidentLabsFoldedIntoExercises_whenTheOwnerReadsTheMenu_thenThereIsNoSeparateIncidentLabsItem()
			throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		mvc.perform(get("/api/menu").with(signedInAs(owner)))
			.andExpect(jsonPath("$.items[*].key", hasItem("exercises")))
			.andExpect(jsonPath("$.items[*].key", not(hasItem("incident-labs"))));
		mvc.perform(get("/api/admin/menu").with(signedInAs(owner)))
			.andExpect(jsonPath("$[*].key", not(hasItem("incident-labs"))));
	}

	@Test
	void givenStaff_whenReadingTheMenu_thenTheLevelTestItemShowsBecauseItsFlagIsOnForThem() throws Exception {
		show("level-test");
		mvc.perform(get("/api/menu").with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andExpect(jsonPath("$.items[*].key", hasItem("level-test")))
			.andExpect(jsonPath("$.items[?(@.key == 'level-test')].flag").value("levelTest"));
	}

	@Test
	void givenTheCourseIsShownAndStaffOnly_whenReadingTheMenu_thenOnlyStaffSeeIt() throws Exception {
		show("course");
		String staff = mvc.perform(get("/api/menu").with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(JsonPath.<List<String>>read(staff, "$.items[?(@.group == 'main')].key")).contains("course");
		assertThat(JsonPath.<List<String>>read(staff, "$.items[?(@.key == 'course')].path"))
			.containsExactly("/courses/");
		mvc.perform(get("/api/menu").with(signedInAs(existingUser())))
			.andExpect(jsonPath("$.items[*].key", not(hasItem("course"))));
	}

	/** An admin shows a hidden entry again at /admin/access. */
	private void show(String key) {
		jdbc.update("update menu_item set visible = true where key = ?", key);
		clearCaches();
	}

	@Test
	void givenThePetGardenIsOwnerOnly_whenReadingTheMenu_thenOnlyTheOwnerSeesItRightAfterThePrepPlan() throws Exception {
		String owner = mvc.perform(get("/api/menu").with(signedInAs(existingUser(SystemRole.OWNER))))
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(JsonPath.<List<String>>read(owner, "$.items[?(@.group == 'mine')].key")).containsSequence("plan",
				"garden", "saved");
		assertThat(JsonPath.<List<String>>read(owner, "$.items[?(@.key == 'garden')].flag")).containsExactly("petGarden");
		for (SystemRole role : List.of(SystemRole.ADMIN, SystemRole.MEMBER)) {
			mvc.perform(get("/api/menu").with(signedInAs(existingUser(role))))
				.andExpect(jsonPath("$.items[*].key", not(hasItem("garden"))));
		}
		mvc.perform(get("/api/menu")).andExpect(jsonPath("$.items[*].key", not(hasItem("garden"))));
	}

	@Test
	void givenOwnerHidesAndBadgesItems_whenOthersReadNext_thenTheMenuFollowsAndChangesAreAudited() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		update(owner, "posts", "{\"visible\":false,\"audience\":\"EVERYONE\"}").andExpect(status().isOk());
		update(owner, "resources", "{\"visible\":true,\"badge\":\"NEW\",\"audience\":\"EVERYONE\"}")
			.andExpect(jsonPath("$.badge").value("NEW"));

		mvc.perform(get("/api/menu"))
			.andExpect(jsonPath("$.items[*].key", not(hasItem("posts"))))
			.andExpect(jsonPath("$.items[?(@.key == 'resources')].badge").value("NEW"));
		mvc.perform(get("/api/admin/menu").with(signedInAs(owner)))
			.andExpect(jsonPath("$[?(@.key == 'posts')].visible").value(false));
		assertThat(auditRows("menu.update", "menu:posts")).isEqualTo(1);
	}

	@Test
	void givenAProOnlyItem_whenFreeAndProMembersRead_thenOnlyProSeesIt() throws Exception {
		update(existingUser(SystemRole.OWNER), "boards", "{\"visible\":true,\"audience\":\"PRO\"}")
			.andExpect(status().isOk());
		AppUser pro = existingUser();
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'MANUAL', "
				+ "now() - interval '1 day', now() + interval '10 days')", pro.id());

		mvc.perform(get("/api/menu").with(signedInAs(existingUser())))
			.andExpect(jsonPath("$.items[*].key", not(hasItem("boards"))));
		mvc.perform(get("/api/menu").with(signedInAs(pro))).andExpect(jsonPath("$.items[*].key", hasItem("boards")));
	}

	@Test
	void givenOwnerReorders_whenReadingNext_thenTheNewOrderAndIncompleteListsAreRefused() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		List<String> reordered = List.of("interview", "roadmap", "posts", "exercises", "course", "level-test", "pro",
				"mentor", "today", "notebook", "simulations", "resources", "vocab");
		reorder(owner, "main", reordered).andExpect(status().isOk());

		String body = mvc.perform(get("/api/menu")).andReturn().getResponse().getContentAsString();
		assertThat(JsonPath.<List<String>>read(body, "$.items[?(@.group == 'main')].key")).startsWith("interview",
				"roadmap");
		assertThat(auditRows("menu.reorder", "menu:main")).isPositive();

		reorder(owner, "main", List.of("interview", "roadmap")).andExpect(status().isBadRequest());
		reorder(owner, "admin", reordered).andExpect(status().isBadRequest());
	}

	@Test
	void givenNoMenuManage_whenEditing_then403_andUnknownPermissionsAreRefused() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		mvc.perform(get("/api/admin/menu").with(signedInAs(admin))).andExpect(status().isForbidden());
		update(admin, "vocab", "{\"visible\":false,\"audience\":\"EVERYONE\"}").andExpect(status().isForbidden());
		update(existingUser(SystemRole.OWNER), "vocab",
				"{\"visible\":true,\"audience\":\"EVERYONE\",\"permission\":\"made.up\"}")
			.andExpect(status().isBadRequest());
		update(existingUser(SystemRole.OWNER), "nope", "{\"visible\":true,\"audience\":\"EVERYONE\"}")
			.andExpect(status().isNotFound());
	}

	private ResultActions update(AppUser actor, String key, String json) throws Exception {
		return mvc.perform(put("/api/admin/menu/" + key).with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private ResultActions reorder(AppUser actor, String group, List<String> keys) throws Exception {
		String list = String.join("\",\"", keys);
		return mvc.perform(put("/api/admin/menu/order").with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"group\":\"" + group + "\",\"keys\":[\"" + list + "\"]}"));
	}

}
