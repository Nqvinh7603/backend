package com.vinhnq.api.access.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;

/**
 * LEVEL_TEST_PUBLIC=true (same property as LevelTestFlowTest, so the context is shared): the env switch wins over the
 * table and the flag cannot be changed from the admin screen.
 */
@TestPropertySource(properties = "app.level-test.public=true")
class FeatureFlagEnvPinTest extends IntegrationTestSupport {

	@Test
	void givenEnvSwitchOn_whenTheTableSaysOff_thenEveryoneStillGetsItAndTheScreenSaysWhy() throws Exception {
		setFlag("level_test", "OFF");
		AppUser owner = existingUser(SystemRole.OWNER);

		mvc.perform(get("/api/level-test/enabled")).andExpect(jsonPath("$.enabled").value(true));
		mvc.perform(get("/api/admin/features").with(signedInAs(owner)))
			.andExpect(jsonPath("$[?(@.key == 'level_test')].audience").value("EVERYONE"))
			.andExpect(jsonPath("$[?(@.key == 'level_test')].stored").value("OFF"))
			.andExpect(jsonPath("$[?(@.key == 'level_test')].pinnedBy").value("LEVEL_TEST_PUBLIC"));
		mvc.perform(put("/api/admin/features/level_test").with(signedInAs(owner))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"audience\":\"STAFF\"}")).andExpect(status().isConflict());
	}

}
