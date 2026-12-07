package com.vinhnq.api.credentials.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import jakarta.servlet.http.Cookie;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** HTTP helpers for the password flows; every login uses its own client IP so IP limits never leak across tests. */
abstract class PasswordAuthSupport extends IntegrationTestSupport {

	static final String PASSWORD = "correct horse battery";

	static final String VERIFY_LINK = "http://localhost:3000/api/auth/verify?token=";

	static final String RESET_LINK = "http://localhost:3000/reset-password/?token=";

	/** Unique per test instance: login_attempt rows persist across tests, so a shared IP would leak failures. */
	protected final String clientIp = "test-" + UUID.randomUUID();

	ResultActions register(String email, String password, String name) throws Exception {
		return postJson("/api/auth/register",
				"{\"email\":\"" + email + "\",\"password\":\"" + password + "\",\"name\":\"" + name + "\"}");
	}

	ResultActions login(String email, String password) throws Exception {
		return login(email, password, clientIp);
	}

	ResultActions login(String email, String password, String ip) throws Exception {
		return mvc.perform(post("/api/auth/login").with(xsrf())
			.header("CF-Connecting-IP", ip)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"));
	}

	ResultActions postJson(String path, String json) throws Exception {
		return mvc.perform(post(path).with(xsrf()).contentType(MediaType.APPLICATION_JSON).content(json));
	}

	ResultActions verify(String token) throws Exception {
		return mvc.perform(get("/api/auth/verify").param("token", token));
	}

	/** Registers, follows the emailed link (it only verifies), signs in and returns the SESSION cookie. */
	Cookie registerAndVerify(String email) throws Exception {
		register(email, PASSWORD, "Nguyen Van A").andExpect(status().isAccepted());
		String token = tokenIn(lastMailTo(email), VERIFY_LINK);
		verify(token).andExpect(status().isFound());
		return login(email, PASSWORD).andExpect(status().isOk()).andReturn().getResponse().getCookie("SESSION");
	}

}
