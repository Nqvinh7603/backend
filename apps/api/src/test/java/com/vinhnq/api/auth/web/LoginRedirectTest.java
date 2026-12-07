package com.vinhnq.api.auth.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.invite.domain.CreatedInvite;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.shared.security.SessionSignIn;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.session.Session;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;

/** How the Google callback outcome is turned into a browser redirect. */
class LoginRedirectTest extends IntegrationTestSupport {

	@Autowired
	LoginSuccessHandler handler;

	@Autowired
	InviteService invites;

	@Autowired
	JdbcIndexedSessionRepository sessions;

	@Test
	void givenInviteParam_whenStartingLogin_thenTokenKeptInSessionAndRedirectToGoogle() throws Exception {
		String token = "A".repeat(43);
		var response = mvc.perform(get("/api/auth/login").param("invite", token))
			.andExpect(status().isFound())
			.andReturn()
			.getResponse();

		String sessionId = new String(Base64.getDecoder().decode(response.getCookie("SESSION").getValue()),
				StandardCharsets.UTF_8);
		Session stored = sessions.findById(sessionId);
		assertThat((String) stored.getAttribute(AuthController.INVITE_TOKEN_ATTRIBUTE)).isEqualTo(token);
	}

	@Test
	void givenMalformedInviteParam_whenStartingLogin_then400() throws Exception {
		mvc.perform(get("/api/auth/login").param("invite", "not a token")).andExpect(status().isBadRequest());
	}

	@Test
	void givenDisabledUser_whenGoogleLoginSucceeds_thenRedirectLoginDisabledAndSessionDropped() throws Exception {
		AppUser user = existingUser();
		setStatus(user.id(), UserStatus.DISABLED);
		MockHttpSession session = new MockHttpSession();

		String redirect = handle(googleLogin(user.googleSub(), user.email(), true), session);

		assertThat(redirect).isEqualTo("http://localhost:3000/?login=disabled");
		assertThat(session.isInvalid()).isTrue();
	}

	@Test
	void givenInviteOnly_whenUnknownEmailSignsIn_thenRedirectInviteRequired() throws Exception {
		setSignupMode(SignupMode.INVITE_ONLY);

		String redirect = handle(googleLogin(UUID.randomUUID().toString(), uniqueEmail(), true), new MockHttpSession());

		assertThat(redirect).isEqualTo("http://localhost:3000/?login=invite_required");
	}

	@Test
	void givenInviteInSession_whenWrongGoogleAccount_thenRedirectBackToInviteWithEmailMismatch() throws Exception {
		CreatedInvite invite = invites.create(existingUser(SystemRole.ADMIN), uniqueEmail(), "MEMBER");
		MockHttpSession session = new MockHttpSession();
		session.setAttribute(AuthController.INVITE_TOKEN_ATTRIBUTE, invite.token().value());

		String redirect = handle(googleLogin(UUID.randomUUID().toString(), uniqueEmail(), true), session);

		assertThat(redirect)
			.isEqualTo("http://localhost:3000/invite/" + invite.token().value() + "?error=email_mismatch");
	}

	@Test
	void givenDeleteAccountReauth_whenStartingLogin_thenFixedReturnPathKept_andGoogleSignInLandsOnTheDeleteBox()
			throws Exception {
		var response = mvc.perform(get("/api/auth/login").param("then", "delete-account").param("locale", "en"))
			.andExpect(status().isFound())
			.andReturn()
			.getResponse();
		String sessionId = new String(Base64.getDecoder().decode(response.getCookie("SESSION").getValue()),
				StandardCharsets.UTF_8);
		Session stored = sessions.findById(sessionId);
		assertThat((String) stored.getAttribute(AuthController.RETURN_ATTRIBUTE))
			.isEqualTo("/en/me/?reauth=1#delete-account");

		AppUser member = existingUser();
		MockHttpSession session = new MockHttpSession();
		session.setAttribute(AuthController.RETURN_ATTRIBUTE, "/me/?reauth=1#delete-account");
		long before = System.currentTimeMillis();

		String redirect = handle(googleLogin(member.googleSub(), member.email(), true), session);

		assertThat(redirect).isEqualTo("http://localhost:3000/me/?reauth=1#delete-account");
		assertThat(session.getAttribute(AuthController.RETURN_ATTRIBUTE)).isNull();
		assertThat((Long) session.getAttribute(SessionSignIn.SIGNED_IN_AT)).isGreaterThanOrEqualTo(before);
	}

	@Test
	void givenUnknownThenParam_whenStartingLogin_thenNoReturnPathStored() throws Exception {
		var response = mvc.perform(get("/api/auth/login").param("then", "https://evil.example"))
			.andExpect(status().isFound())
			.andReturn()
			.getResponse();
		if (response.getCookie("SESSION") != null) {
			String sessionId = new String(Base64.getDecoder().decode(response.getCookie("SESSION").getValue()),
					StandardCharsets.UTF_8);
			Session stored = sessions.findById(sessionId);
			assertThat((Object) stored.getAttribute(AuthController.RETURN_ATTRIBUTE)).isNull();
		}
	}

	@Test
	void givenInviteInSession_whenMatchingGoogleAccount_thenRedirectHomeWithRole() throws Exception {
		String email = uniqueEmail();
		CreatedInvite invite = invites.create(existingUser(SystemRole.ADMIN), email, "EDITOR");
		MockHttpSession session = new MockHttpSession();
		session.setAttribute(AuthController.INVITE_TOKEN_ATTRIBUTE, invite.token().value());
		String sub = UUID.randomUUID().toString();

		String redirect = handle(googleLogin(sub, email, true), session);

		assertThat(redirect).isEqualTo("http://localhost:3000/?welcome=1");
		assertThat(users.requireBySub(sub).role().key()).isEqualTo("EDITOR");
		assertThat(session.getAttribute(AuthController.INVITE_TOKEN_ATTRIBUTE)).isNull();
	}

	private String handle(OAuth2AuthenticationToken login, MockHttpSession session) throws Exception {
		MockHttpServletRequest request = new MockHttpServletRequest();
		request.setSession(session);
		MockHttpServletResponse response = new MockHttpServletResponse();
		handler.onAuthenticationSuccess(request, response, login);
		return response.getRedirectedUrl();
	}

	private static OAuth2AuthenticationToken googleLogin(String sub, String email, boolean verified) {
		Instant now = Instant.now();
		Map<String, Object> claims = new HashMap<>(Map.of("sub", sub, "email", email, "name", "Invitee"));
		claims.put("email_verified", verified);
		var user = new DefaultOidcUser(AuthorityUtils.createAuthorityList("OIDC_USER"),
				new OidcIdToken("id-token", now, now.plusSeconds(3600), claims));
		return new OAuth2AuthenticationToken(user, user.getAuthorities(), "google");
	}

}
