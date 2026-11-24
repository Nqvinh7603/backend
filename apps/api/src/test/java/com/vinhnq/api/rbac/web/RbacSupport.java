package com.vinhnq.api.rbac.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

abstract class RbacSupport extends IntegrationTestSupport {

	static String uniqueKey(String prefix) {
		return prefix + "_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase().replace('-', '_');
	}

	ResultActions createRole(AppUser actor, String key, int rank, List<String> permissions) throws Exception {
		String perms = permissions.stream().map(p -> "\"" + p + "\"").collect(Collectors.joining(","));
		return mvc.perform(post("/api/admin/roles").with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"key\":\"" + key + "\",\"name\":\"" + key + " role\",\"description\":\"test\",\"rank\":" + rank
					+ ",\"permissions\":[" + perms + "]}"));
	}

	/** Creates a custom role as OWNER and returns its id. */
	long customRole(int rank, String... permissions) throws Exception {
		String body = createRole(existingUser(SystemRole.OWNER), uniqueKey("R"), rank, List.of(permissions))
			.andExpect(status().isCreated())
			.andReturn()
			.getResponse()
			.getContentAsString();
		return ((Number) JsonPath.read(body, "$.id")).longValue();
	}

	AppUser userWithRole(long roleId) {
		AppUser user = existingUser();
		jdbc.update("update app_user set role_id = ? where id = ?", roleId, user.id());
		return users.requireById(user.id());
	}

	ResultActions patchRole(AppUser actor, long roleId, String json) throws Exception {
		return mvc.perform(patch("/api/admin/roles/" + roleId).with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	ResultActions patchUser(AppUser actor, long userId, String json) throws Exception {
		return mvc.perform(patch("/api/admin/users/" + userId).with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	long roleId(SystemRole role) {
		return jdbc.queryForObject("select id from role where key = ?", Long.class, role.key());
	}

}
