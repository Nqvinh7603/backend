package com.vinhnq.api.credentials.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.FakeMailConfiguration.SentMail;
import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.invite.domain.CreatedInvite;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.shared.domain.SecretToken;
import com.vinhnq.api.user.domain.AppUser;
import jakarta.servlet.http.Cookie;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

class RegistrationTest extends PasswordAuthSupport {

	@Autowired
	InviteService invites;

	@Test
	void givenNewEmail_whenRegistering_then202AndVietnameseVerificationMailFromSiteName() throws Exception {
		String email = uniqueEmail();

		register(email.toUpperCase(), PASSWORD, "Nguyen Van A").andExpect(status().isAccepted());

		SentMail mail = lastMailTo(email);
		assertThat(mail.from()).isEqualTo("sender@example.com");
		assertThat(mail.fromName()).isEqualTo("SteelReed");
		assertThat(mail.subject()).startsWith("Xác nhận email");
		assertThat(mail.html()).contains(VERIFY_LINK).contains("Nguyen Van A");
		assertThat(tokenIn(mail, VERIFY_LINK)).isNotBlank();
		AppUser user = users.findByEmail(email).orElseThrow();
		assertThat(user.hasPassword()).isTrue();
		assertThat(user.hasGoogle()).isFalse();
	}

	@Test
	void givenEnglishAcceptLanguage_whenRegistering_thenEnglishMail() throws Exception {
		String email = uniqueEmail();

		mvc.perform(post("/api/auth/register").with(xsrf())
			.header("Accept-Language", "en-US,en;q=0.9")
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\",\"name\":\"Ann\"}"))
			.andExpect(status().isAccepted());

		assertThat(lastMailTo(email).subject()).startsWith("Confirm your email");
	}

	@Test
	void givenRegistration_whenReadingDatabase_thenOnlyHashesAreStored() throws Exception {
		String email = uniqueEmail();
		register(email, PASSWORD, "A").andExpect(status().isAccepted());
		String token = tokenIn(lastMailTo(email), VERIFY_LINK);

		Map<String, Object> tokenRow = jdbc.queryForMap(
				"select t.* from auth_token t join app_user u on u.id = t.user_id where u.email = ?", email);
		assertThat(tokenRow.get("token_hash")).isEqualTo(new SecretToken(token).hash());
		assertThat(tokenRow.values()).noneSatisfy(v -> assertThat(String.valueOf(v)).contains(token));
		String hash = jdbc.queryForObject(
				"select c.password_hash from password_credential c join app_user u on u.id = c.user_id where u.email = ?",
				String.class, email);
		assertThat(hash).startsWith("{bcrypt}$2a$12$").doesNotContain(PASSWORD);
	}

	@Test
	void givenWeakPasswords_whenRegistering_then400() throws Exception {
		String email = uniqueEmail();
		register(email, "short1", "A").andExpect(status().isBadRequest());
		register(email, "password123", "A").andExpect(status().isBadRequest());
		register(email, "aaaaaaaaaaaa", "A").andExpect(status().isBadRequest());
		register(email, email, "A").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.detail").value("Mật khẩu không được trùng với email"));
		register("not-an-email", PASSWORD, "A").andExpect(status().isBadRequest());
		assertThat(users.findByEmail(email)).isEmpty();
	}

	@Test
	void givenVerifiedPasswordAccount_whenRegisteringSameEmail_then409Generic() throws Exception {
		String email = uniqueEmail();
		registerAndVerify(email);

		register(email, "another long passphrase", "B").andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("Quên mật khẩu")));
	}

	@Test
	void givenGoogleOnlyAccount_whenRegisteringSameEmail_then409WithSameMessage() throws Exception {
		AppUser google = existingUser();
		String email = uniqueEmail();
		registerAndVerify(email);

		String googleBody = register(google.email(), PASSWORD, "B").andExpect(status().isConflict())
			.andReturn()
			.getResponse()
			.getContentAsString();
		String passwordBody = register(email, PASSWORD, "B").andReturn().getResponse().getContentAsString();
		assertThat(googleBody.replace(google.email(), "")).isEqualTo(passwordBody.replace(email, ""));
	}

	@Test
	void givenUnverifiedRegistration_whenRegisteringAgain_then202AndOnlyNewLinkWorks() throws Exception {
		String email = uniqueEmail();
		register(email, PASSWORD, "First").andExpect(status().isAccepted());
		String oldToken = tokenIn(lastMailTo(email), VERIFY_LINK);

		register(email, "a different passphrase", "Second").andExpect(status().isAccepted());
		String newToken = tokenIn(lastMailTo(email), VERIFY_LINK);

		verify(oldToken).andExpect(header().string("Location", "http://localhost:3000/login/?error=verify_invalid"));
		verify(newToken).andExpect(header().string("Location", "http://localhost:3000/login/?verified=1"));
		login(email, "a different passphrase").andExpect(status().isOk())
			.andExpect(jsonPath("$.user.name").value("Second"));
	}

	@Test
	void givenVerificationLink_whenFollowed_thenVerifiedButNotSignedIn_andSentToLoginWithVerifiedFlag()
			throws Exception {
		String email = uniqueEmail();
		register(email, PASSWORD, "Nguyen Van A").andExpect(status().isAccepted());
		String token = tokenIn(lastMailTo(email), VERIFY_LINK);

		// A GET link must not open a session: whoever sends someone their own link would sign them into it (login CSRF).
		var response = verify(token).andExpect(status().isFound())
			.andExpect(header().string("Location", "http://localhost:3000/login/?verified=1"))
			.andReturn()
			.getResponse();
		assertThat(response.getCookie("SESSION")).isNull();

		Cookie session = login(email, PASSWORD).andExpect(status().isOk()).andReturn().getResponse().getCookie("SESSION");
		mvc.perform(get("/api/me").cookie(session))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.email").value(email))
			.andExpect(jsonPath("$.role.key").value("MEMBER"))
			.andExpect(jsonPath("$.hasPassword").value(true))
			.andExpect(jsonPath("$.hasGoogle").value(false));
	}

	@Test
	void givenUsedOrExpiredOrBogusToken_whenVerifying_thenRedirectVerifyInvalid() throws Exception {
		String email = uniqueEmail();
		register(email, PASSWORD, "A").andExpect(status().isAccepted());
		String token = tokenIn(lastMailTo(email), VERIFY_LINK);
		verify(token).andExpect(status().isFound());

		String invalid = "http://localhost:3000/login/?error=verify_invalid";
		verify(token).andExpect(header().string("Location", invalid));
		verify("bogus").andExpect(header().string("Location", invalid));
		mvc.perform(get("/api/auth/verify")).andExpect(header().string("Location", invalid));

		String other = uniqueEmail();
		register(other, PASSWORD, "B").andExpect(status().isAccepted());
		String expiring = tokenIn(lastMailTo(other), VERIFY_LINK);
		jdbc.update("update auth_token set expires_at = now() - interval '1 second' where token_hash = ?",
				new SecretToken(expiring).hash());
		verify(expiring).andExpect(header().string("Location", invalid));
	}

	@Test
	void givenInviteOnlyWithoutInvite_whenRegistering_then403AndNoUser() throws Exception {
		setSignupMode(SignupMode.INVITE_ONLY);
		String email = uniqueEmail();

		register(email, PASSWORD, "A").andExpect(status().isForbidden());

		assertThat(users.findByEmail(email)).isEmpty();
	}

	@Test
	void givenInviteOnlyWithPendingInvite_whenRegisteringAndVerifying_thenInviteRoleAndInviteAccepted()
			throws Exception {
		setSignupMode(SignupMode.INVITE_ONLY);
		String email = uniqueEmail();
		CreatedInvite invite = invites.create(existingUser(SystemRole.ADMIN), email, "EDITOR");

		Cookie session = registerAndVerify(email);

		mvc.perform(get("/api/me").cookie(session)).andExpect(jsonPath("$.role.key").value("EDITOR"));
		assertThat(auditRows("invite.accept", "invite:" + invite.invite().id())).isEqualTo(1);
	}

	@Test
	void givenOwnerEmail_whenRegisteringAndVerifying_thenOwner() throws Exception {
		Cookie session = registerAndVerify("pw.owner2@example.com");

		mvc.perform(get("/api/me").cookie(session)).andExpect(jsonPath("$.role.key").value("OWNER"));
	}

	@Test
	void givenAnyEmail_whenResendingVerification_thenAlways202AndOnlyUnverifiedGetMail() throws Exception {
		String unknown = uniqueEmail();
		postJson("/api/auth/verify/resend", "{\"email\":\"" + unknown + "\"}").andExpect(status().isAccepted());
		deliverMail();
		assertThat(mailbox.sentTo(unknown)).isEmpty();

		String pending = uniqueEmail();
		register(pending, PASSWORD, "A").andExpect(status().isAccepted());
		postJson("/api/auth/verify/resend", "{\"email\":\"" + pending + "\"}").andExpect(status().isAccepted());
		deliverMail();
		assertThat(mailbox.sentTo(pending)).hasSize(2);
	}

	@Test
	void givenThreeMailsIn15Minutes_whenResendingAgain_thenNoFourthMailAndOldLinkStillWorks() throws Exception {
		String email = uniqueEmail();
		register(email, PASSWORD, "A").andExpect(status().isAccepted());
		postJson("/api/auth/verify/resend", "{\"email\":\"" + email + "\"}").andExpect(status().isAccepted());
		postJson("/api/auth/verify/resend", "{\"email\":\"" + email + "\"}").andExpect(status().isAccepted());
		String third = tokenIn(lastMailTo(email), VERIFY_LINK);

		postJson("/api/auth/verify/resend", "{\"email\":\"" + email + "\"}").andExpect(status().isAccepted());

		deliverMail();
		assertThat(mailbox.sentTo(email)).hasSize(3);
		verify(third).andExpect(header().string("Location", "http://localhost:3000/login/?verified=1"));
	}

}
