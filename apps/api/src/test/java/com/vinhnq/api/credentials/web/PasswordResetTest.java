package com.vinhnq.api.credentials.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.FakeMailConfiguration.SentMail;
import com.vinhnq.api.shared.domain.SecretToken;
import com.vinhnq.api.user.domain.AppUser;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

class PasswordResetTest extends PasswordAuthSupport {

	static final String NEW_PASSWORD = "brand new passphrase";

	@Test
	void givenUnknownEmail_whenForgotPassword_then202AndNoMail() throws Exception {
		String email = uniqueEmail();

		forgot(email).andExpect(status().isAccepted());

		deliverMail();
		assertThat(mailbox.sentTo(email)).isEmpty();
	}

	@Test
	void givenAccount_whenForgotPassword_thenResetLinkMailedAndOneHourExpiry() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);

		forgot(email).andExpect(status().isAccepted());

		SentMail mail = lastMailTo(email);
		assertThat(mail.subject()).startsWith("Đặt lại mật khẩu");
		String token = tokenIn(mail, RESET_LINK);
		Integer minutes = jdbc.queryForObject(
				"select round(extract(epoch from expires_at - created_at) / 60)::int from auth_token where token_hash = ?",
				Integer.class, new SecretToken(token).hash());
		assertThat(minutes).isEqualTo(60);
	}

	@Test
	void givenResetLink_whenResetting_then204OldSessionsKilledAndOnlyNewPasswordWorks() throws Exception {
		String email = uniqueEmail();
		Cookie oldSession = registerAndVerify(email);
		mvc.perform(get("/api/me").cookie(oldSession)).andExpect(status().isOk());
		forgot(email).andExpect(status().isAccepted());
		String token = tokenIn(lastMailTo(email), RESET_LINK);

		reset(token, NEW_PASSWORD).andExpect(status().isNoContent());

		mvc.perform(get("/api/me").cookie(oldSession)).andExpect(status().isUnauthorized());
		login(email, PASSWORD).andExpect(status().isUnauthorized());
		login(email, NEW_PASSWORD).andExpect(status().isOk());
		AppUser user = users.findByEmail(email).orElseThrow();
		assertThat(auditRows("password.reset", "user:" + user.id())).isEqualTo(1);
	}

	@Test
	void givenUsedExpiredOrBogusToken_whenResetting_then410() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);
		forgot(email).andExpect(status().isAccepted());
		String token = tokenIn(lastMailTo(email), RESET_LINK);
		reset(token, NEW_PASSWORD).andExpect(status().isNoContent());

		reset(token, "yet another passphrase").andExpect(status().isGone());
		reset("bogus", NEW_PASSWORD).andExpect(status().isGone());

		forgot(email).andExpect(status().isAccepted());
		String expiring = tokenIn(lastMailTo(email), RESET_LINK);
		jdbc.update("update auth_token set expires_at = now() - interval '1 second' where token_hash = ?",
				new SecretToken(expiring).hash());
		reset(expiring, NEW_PASSWORD).andExpect(status().isGone());
	}

	@Test
	void givenWeakNewPassword_whenResetting_then400AndTokenStillUsable() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);
		forgot(email).andExpect(status().isAccepted());
		String token = tokenIn(lastMailTo(email), RESET_LINK);

		reset(token, "short").andExpect(status().isBadRequest());
		reset(token, email).andExpect(status().isBadRequest());

		reset(token, NEW_PASSWORD).andExpect(status().isNoContent());
	}

	@Test
	void givenGoogleOnlyUser_whenResettingPassword_thenPasswordLoginWorksForSameAccount() throws Exception {
		AppUser google = existingUser();
		forgot(google.email()).andExpect(status().isAccepted());
		String token = tokenIn(lastMailTo(google.email()), RESET_LINK);

		reset(token, NEW_PASSWORD).andExpect(status().isNoContent());

		login(google.email(), NEW_PASSWORD).andExpect(status().isOk())
			.andExpect(jsonPath("$.user.id").value(google.id()))
			.andExpect(jsonPath("$.user.hasPassword").value(true))
			.andExpect(jsonPath("$.user.hasGoogle").value(true));
	}

	private ResultActions forgot(String email) throws Exception {
		return postJson("/api/auth/password/forgot", "{\"email\":\"" + email + "\"}");
	}

	private ResultActions reset(String token, String password) throws Exception {
		return postJson("/api/auth/password/reset", "{\"token\":\"" + token + "\",\"password\":\"" + password + "\"}");
	}

}
