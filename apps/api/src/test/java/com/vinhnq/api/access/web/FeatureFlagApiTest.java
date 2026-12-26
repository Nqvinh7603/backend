package com.vinhnq.api.access.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Feature flags: one table, one service, checked on the next request, audited, and only by features.manage. */
class FeatureFlagApiTest extends IntegrationTestSupport {

	@AfterEach
	void resetMaxLaunch() {
		jdbc.update("update pro_max_launch set launched_at = null");
		jdbc.update("update pro_voucher set active = false, starts_at = null, ends_at = null where code = 'MAXLAUNCH'");
	}

	@Test
	void givenTheFlagEnum_thenEveryFlagHasExactlyOneRow() {
		assertThat(jdbc.queryForList("select key from feature_flag order by key", String.class))
			.containsExactlyElementsOf(Arrays.stream(Flag.values()).map(Flag::key).sorted().toList());
	}

	@Test
	void givenAdminWithoutFeaturesManage_whenListingOrChanging_then403() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		mvc.perform(get("/api/admin/features").with(signedInAs(admin))).andExpect(status().isForbidden());
		change(admin, "review_pr", "MEMBER").andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/features").with(signedInAs(existingUser()))).andExpect(status().isForbidden());
	}

	@Test
	void givenOwner_whenListing_thenTodaysBehaviourIsSeeded() throws Exception {
		mvc.perform(get("/api/admin/features").with(signedInAs(existingUser(SystemRole.OWNER))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[?(@.key == 'review_pr')].audience").value("OWNER"))
			.andExpect(jsonPath("$[?(@.key == 'review_pr')].launchAudience").value("MEMBER"))
			.andExpect(jsonPath("$[?(@.key == 'level_test')].audience").value("STAFF"))
			.andExpect(jsonPath("$[?(@.key == 'pro_max')].audiences[0]").value("STAFF"))
			.andExpect(jsonPath("$[?(@.key == 'pro_max')].audiences.length()").value(2));
	}

	@Test
	void givenOwnerLaunchesReviewPr_whenAMemberAsksNext_thenItIsOpenAndTheChangeIsAudited() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser member = existingUser();
		mvc.perform(get("/api/review-pr").with(signedInAs(member))).andExpect(status().isNotFound());
		mvc.perform(get("/api/me").with(signedInAs(member))).andExpect(jsonPath("$.features.reviewPr").value(false));

		change(owner, "review_pr", "MEMBER").andExpect(status().isOk())
			.andExpect(jsonPath("$.audience").value("MEMBER"))
			.andExpect(jsonPath("$.updatedBy").value(owner.email()));

		mvc.perform(get("/api/review-pr").with(signedInAs(member))).andExpect(status().isOk());
		mvc.perform(get("/api/me").with(signedInAs(member))).andExpect(jsonPath("$.features.reviewPr").value(true));
		mvc.perform(get("/api/auth/session").with(signedInAs(member))).andExpect(jsonPath("$.reviewPr").value(true));
		assertThat(auditRows("feature.change", "feature:review_pr")).isPositive();

		change(owner, "review_pr", "OFF").andExpect(status().isOk());
		mvc.perform(get("/api/review-pr").with(signedInAs(owner))).andExpect(status().isNotFound());
	}

	@Test
	void givenOwnerOnlyNotebooksAndIncidentLabs_whenOpenedToMembers_thenTheSessionCarriesBothFlags() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser member = existingUser();
		mvc.perform(get("/api/auth/session").with(signedInAs(member)))
			.andExpect(jsonPath("$.notebook").value(false))
			.andExpect(jsonPath("$.incidentLabs").value(false));
		mvc.perform(get("/api/auth/session").with(signedInAs(owner))).andExpect(jsonPath("$.notebook").value(true));

		change(owner, "notebook", "MEMBER").andExpect(status().isOk());
		change(owner, "incident_labs", "MEMBER").andExpect(status().isOk());

		mvc.perform(get("/api/auth/session").with(signedInAs(member)))
			.andExpect(jsonPath("$.notebook").value(true))
			.andExpect(jsonPath("$.incidentLabs").value(true));
		mvc.perform(get("/api/me").with(signedInAs(member))).andExpect(jsonPath("$.features.notebook").value(true));
	}

	@Test
	void givenTheSeededPetGarden_whenSessionsAreChecked_thenOnlyTheOwnerHasIt() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser admin = existingUser(SystemRole.ADMIN);
		AppUser member = existingUser();
		for (AppUser other : List.of(admin, member)) {
			mvc.perform(get("/api/auth/session").with(signedInAs(other))).andExpect(jsonPath("$.petGarden").value(false));
			mvc.perform(get("/api/me").with(signedInAs(other))).andExpect(jsonPath("$.features.petGarden").value(false));
		}
		mvc.perform(get("/api/auth/session").with(signedInAs(owner))).andExpect(jsonPath("$.petGarden").value(true));
		mvc.perform(get("/api/me").with(signedInAs(owner))).andExpect(jsonPath("$.features.petGarden").value(true));
	}

	@Test
	void givenAProAudience_whenFreeAndProMembersAsk_thenOnlyProGetsIn() throws Exception {
		AppUser free = existingUser();
		AppUser pro = existingUser();
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'MANUAL', "
				+ "now() - interval '1 day', now() + interval '10 days')", pro.id());

		change(existingUser(SystemRole.OWNER), "level_test", "PRO").andExpect(status().isOk());

		mvc.perform(get("/api/level-test/me").with(signedInAs(free))).andExpect(status().isNotFound());
		mvc.perform(get("/api/level-test/me").with(signedInAs(pro))).andExpect(status().isOk());
		mvc.perform(get("/api/level-test/enabled")).andExpect(jsonPath("$.enabled").value(false));
	}

	@Test
	void givenNothingLaunched_whenAGuestAsksWhatIsLaunched_thenNoUnreleasedFeatureIsNamed() throws Exception {
		mvc.perform(get("/api/features/launched"))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", containsString("public")))
			.andExpect(header().doesNotExist("Set-Cookie"))
			.andExpect(jsonPath("$.everyone").isEmpty())
			.andExpect(jsonPath("$.members").isEmpty());
	}

	@Test
	void givenNotebookForEveryoneAndReviewPrForMembers_whenAGuestAsks_thenEachIsListedUnderItsAudience() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		change(owner, "notebook", "EVERYONE").andExpect(status().isOk());
		change(owner, "review_pr", "MEMBER").andExpect(status().isOk());
		change(owner, "incident_labs", "PRO").andExpect(status().isOk());

		mvc.perform(get("/api/features/launched"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.everyone").value(contains("notebook")))
			.andExpect(jsonPath("$.members").value(containsInAnyOrder("notebook", "reviewPr")));
	}

	@Test
	void givenAnAudienceTheFlagDoesNotOffer_whenChanging_then400() throws Exception {
		change(existingUser(SystemRole.OWNER), "pro_max", "MEMBER").andExpect(status().isBadRequest());
		change(existingUser(SystemRole.OWNER), "no_such_flag", "MEMBER").andExpect(status().isNotFound());
	}

	@Test
	void givenOwnerLaunchesMaxFromTheAccessScreen_thenTheLaunchOfferOpensLikeTheOldSwitch() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		change(owner, "pro_max", "EVERYONE").andExpect(status().isOk());

		assertThat(jdbc.queryForObject("select launched_at is not null from pro_max_launch", Boolean.class)).isTrue();
		assertThat(jdbc.queryForObject("select active from pro_voucher where code = 'MAXLAUNCH'", Boolean.class))
			.isTrue();
		mvc.perform(get("/api/admin/pro/max-launch").with(signedInAs(owner))).andExpect(jsonPath("$.enabled").value(true));
		mvc.perform(get("/api/level-test/enabled")).andExpect(jsonPath("$.maxLaunched").value(true));
	}

	private ResultActions change(AppUser actor, String key, String audience) throws Exception {
		return mvc.perform(put("/api/admin/features/" + key).with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"audience\":\"" + audience + "\",\"note\":\"test\"}"));
	}

}
