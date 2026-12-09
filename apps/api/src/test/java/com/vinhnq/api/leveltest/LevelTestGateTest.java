package com.vinhnq.api.leveltest;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import org.junit.jupiter.api.Test;

/** Launch flag OFF (the default): owners and admins only; members and guests see nothing at all. */
class LevelTestGateTest extends IntegrationTestSupport {

	@Test
	void givenFlagOff_whenAMemberOrGuestAsks_thenEverythingIs404AndNoMenuFlag() throws Exception {
		AppUser member = existingUser();
		mvc.perform(get("/api/level-test/me").with(signedInAs(member))).andExpect(status().isNotFound());
		mvc.perform(post("/api/level-test/attempts").with(signedInAs(member)).with(xsrf())).andExpect(status().isNotFound());
		mvc.perform(get("/api/level-test/leaderboard").with(signedInAs(member))).andExpect(status().isNotFound());
		mvc.perform(get("/api/level-test/me")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/me").with(signedInAs(member))).andExpect(jsonPath("$.features.levelTest").value(false));
		mvc.perform(get("/api/level-test/enabled")).andExpect(jsonPath("$.enabled").value(false));
	}

	@Test
	void givenFlagOff_whenOwnerOrAdminAsks_thenTheTestIsOpenForThem() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser admin = existingUser(SystemRole.ADMIN);
		mvc.perform(get("/api/level-test/me").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.questions").value(20))
			.andExpect(jsonPath("$.secondsPerQuestion").value(60));
		mvc.perform(get("/api/level-test/me").with(signedInAs(admin))).andExpect(status().isOk());
		mvc.perform(get("/api/me").with(signedInAs(owner))).andExpect(jsonPath("$.features.levelTest").value(true));
	}

}
