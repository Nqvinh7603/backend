package com.vinhnq.api.pro.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

abstract class ProSupport extends IntegrationTestSupport {

	static final String TOKEN = "test-content-token";

	@Autowired
	EntitlementService entitlements;

	@Autowired
	TransactionTemplate tx;

	/**
	 * Plans first sold on 13/12/2026 (V40, V43) stay off unless a test turns them on, so the plan lists other tests
	 * read do not change once the real date passes the switch.
	 */
	@org.junit.jupiter.api.BeforeEach
	void plansFromTheSwitchOff() {
		jdbc.update("update pro_plan set active = false where code in ('PRO_1M', 'PRO_7D')");
	}

	AppUser proUser() {
		AppUser user = existingUser();
		grant(user, null);
		return user;
	}

	void grant(AppUser user, Instant expiresAt) {
		tx.executeWithoutResult(s -> entitlements.grant(user.id(), EntitlementSource.MANUAL, null, expiresAt, null, "test", null));
	}

	AppUser admin() {
		return existingUser(SystemRole.ADMIN);
	}

	ResultActions postJson(AppUser user, String url, String json) throws Exception {
		return mvc.perform(post(url).with(signedInAs(user)).with(xsrf()).contentType(MediaType.APPLICATION_JSON).content(json));
	}

	/** Body of a manual admin confirm: the bank reference the admin read off the statement (unique per order). */
	static String bankRef(String code) {
		return "{\"bankRef\":\"FT26" + code + "\"}";
	}

	ResultActions getAs(AppUser user, String url) throws Exception {
		return mvc.perform(get(url).with(signedInAs(user)));
	}

	static String read(ResultActions result, String path) throws Exception {
		Object value = JsonPath.read(result.andReturn().getResponse().getContentAsString(), path);
		return value == null ? null : value.toString();
	}

	static String json(String value) {
		return value == null ? "null" : "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
	}

}
