package com.vinhnq.api.credentials.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class PasswordLoginTest extends PasswordAuthSupport {

	@Test
	void givenVerifiedAccount_whenLoggingIn_then200WithUserSessionAndFreshCsrfToken() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);

		var response = login(email.toUpperCase(), PASSWORD).andExpect(status().isOk())
			.andExpect(jsonPath("$.user.email").value(email))
			.andExpect(jsonPath("$.user.role.key").value("MEMBER"))
			.andExpect(jsonPath("$.user.hasPassword").value(true))
			.andExpect(jsonPath("$.user.hasGoogle").value(false))
			.andReturn()
			.getResponse();

		Cookie session = response.getCookie("SESSION");
		assertThat(session.isHttpOnly()).isTrue();
		assertThat(response.getCookie("XSRF-TOKEN")).isNotNull();
		mvc.perform(get("/api/me").cookie(session)).andExpect(jsonPath("$.email").value(email));
	}

	@Test
	void givenTurnstileKeysAbsent_thenConfigHasNoSiteKeyAndLoginNeedsNoToken() throws Exception {
		mvc.perform(get("/api/auth/turnstile")).andExpect(status().isOk()).andExpect(jsonPath("$.siteKey").isEmpty());
		login("nobody-" + uniqueEmail(), "wrong").andExpect(status().isUnauthorized());
	}

	@Test
	void givenNoCsrfToken_whenLoggingIn_then403() throws Exception {
		mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"a@example.com\",\"password\":\"whatever\"}")).andExpect(status().isForbidden());
	}

	@Test
	void givenWrongPasswordOrUnknownEmail_whenLoggingIn_thenSame401() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);

		String wrongPassword = login(email, "wrong password!!").andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.error").value("invalid_credentials"))
			.andExpect(jsonPath("$.detail").value("Email hoặc mật khẩu không đúng"))
			.andReturn()
			.getResponse()
			.getContentAsString();
		String unknownEmail = login(uniqueEmail(), PASSWORD).andExpect(status().isUnauthorized())
			.andReturn()
			.getResponse()
			.getContentAsString();
		String googleOnly = login(existingUser().email(), PASSWORD).andExpect(status().isUnauthorized())
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(unknownEmail).isEqualTo(wrongPassword).isEqualTo(googleOnly);
	}

	@Test
	void givenUnverifiedAccount_whenLoggingIn_then403UnverifiedOnlyWithCorrectPassword() throws Exception {
		String email = uniqueEmail();
		register(email, PASSWORD, "A").andExpect(status().isAccepted());

		login(email, PASSWORD).andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("unverified"));
		login(email, "wrong password!!").andExpect(status().isUnauthorized());
	}

	@Test
	void givenDisabledAccount_whenLoggingIn_then403Disabled() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);
		AppUser user = users.findByEmail(email).orElseThrow();
		setStatus(user.id(), UserStatus.DISABLED);

		login(email, PASSWORD).andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("disabled"));
	}

	@Test
	void givenFiveFailuresForEmail_whenLoggingInEvenCorrectly_then429() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);
		for (int i = 0; i < 5; i++) {
			login(email, "wrong password " + i).andExpect(status().isUnauthorized());
		}

		login(email, PASSWORD).andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.status").value(429));
	}

	@Test
	void givenFiveFailuresForEmailFromAnotherIp_whenOwnerLogsInFromTheirIp_then200NotLockedOut() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);
		for (int i = 0; i < 5; i++) {
			login(email, "wrong password " + i, "203.0.113.66").andExpect(status().isUnauthorized());
		}

		login(email, PASSWORD, "203.0.113.66").andExpect(status().isTooManyRequests());
		login(email, PASSWORD, "198.51.100.23").andExpect(status().isOk());
	}

	@Test
	void givenFiftyFailuresForEmailSpreadOverManyIps_whenLoggingInFromAFreshIp_then429() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);
		for (int i = 0; i < 50; i++) {
			jdbc.update("insert into login_attempt (email, ip, success) values (?, ?, false)", email, "192.0.2." + i);
		}

		login(email, PASSWORD, "198.51.100.24").andExpect(status().isTooManyRequests());
	}

	@Test
	void givenFailuresOlderThan15Minutes_whenLoggingIn_thenTheyDoNotCount() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);
		for (int i = 0; i < 5; i++) {
			login(email, "wrong password " + i).andExpect(status().isUnauthorized());
		}
		jdbc.update("update login_attempt set at = now() - interval '16 minutes' where email = ?", email);

		login(email, PASSWORD).andExpect(status().isOk());
	}

	@Test
	void givenTwentyFailuresFromOneIp_whenLoggingInToAnotherAccount_then429() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);
		for (int i = 0; i < 20; i++) {
			login(uniqueEmail(), PASSWORD).andExpect(status().isUnauthorized());
		}

		login(email, PASSWORD).andExpect(status().isTooManyRequests());
		login(email, PASSWORD, "198.51.100.7").andExpect(status().isOk());
	}

	@Test
	void givenOwnerEmail_whenLoggingInWithPassword_thenOwnerIsReasserted() throws Exception {
		String email = "pw.owner@example.com";
		if (users.findByEmail(email).isEmpty()) {
			registerAndVerify(email);
		}
		setRoleByEmail(email);

		login(email, PASSWORD).andExpect(status().isOk()).andExpect(jsonPath("$.user.role.key").value("OWNER"));
	}

	private void setRoleByEmail(String email) {
		jdbc.update("update app_user set role_id = (select id from role where key = 'MEMBER') where email = ?", email);
	}

}
