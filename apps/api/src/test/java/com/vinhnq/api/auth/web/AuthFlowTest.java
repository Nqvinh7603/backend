package com.vinhnq.api.auth.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.shared.security.SessionAuthentication;
import com.vinhnq.api.user.domain.AppUser;
import jakarta.servlet.http.Cookie;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;

class AuthFlowTest extends IntegrationTestSupport {

	@Autowired
	JdbcIndexedSessionRepository sessions;

	@Test
	void givenAnonymous_whenGetLogin_thenRedirectsToGoogleAuthorizationUnderApi() throws Exception {
		mvc.perform(get("/api/auth/login"))
			.andExpect(status().isFound())
			.andExpect(header().string("Location", "http://localhost:3000/api/auth/oauth2/authorization/google"));
	}

	@Test
	void givenAnonymous_whenStartAuthorization_thenRedirectsToGoogleWithCallbackAndSetsSessionCookie()
			throws Exception {
		var response = mvc.perform(get("/api/auth/oauth2/authorization/google"))
			.andExpect(status().isFound())
			.andReturn()
			.getResponse();

		String location = URLDecoder.decode(response.getHeader("Location"), StandardCharsets.UTF_8);
		assertThat(location).startsWith("https://accounts.google.com/")
			.contains("redirect_uri=http://localhost:3000/api/auth/oauth2/code/google")
			.contains("scope=openid profile email");
		assertThat(response.getHeaders("Set-Cookie")).anySatisfy(cookie -> assertThat(cookie).startsWith("SESSION=")
			.contains("HttpOnly")
			.contains("SameSite=Lax")
			.contains("Path=/"));
	}

	@Test
	void givenCallbackWithoutAuthorizationRequest_whenGoogleRedirectsBack_thenRedirectsToLoginFailed()
			throws Exception {
		mvc.perform(get("/api/auth/oauth2/code/google").param("code", "x").param("state", "y"))
			.andExpect(status().isFound())
			.andExpect(header().string("Location", "http://localhost:3000/?login=failed"));
	}

	@Test
	void givenAnonymous_whenGetMe_then401JsonNotRedirect() throws Exception {
		mvc.perform(get("/api/me"))
			.andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.error").value("unauthenticated"))
			.andExpect(header().doesNotExist("Location"));
	}

	@Test
	void givenAnonymous_whenGetSession_then401Json() throws Exception {
		mvc.perform(get("/api/auth/session"))
			.andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.error").value("unauthenticated"));
	}

	@Test
	void givenUnknownSessionCookie_whenGetSession_then401() throws Exception {
		mvc.perform(get("/api/auth/session").cookie(new Cookie("SESSION", "Zm9v")))
			.andExpect(status().isUnauthorized());
	}

	@Test
	void givenSignedIn_whenGetSession_then200WithTierNotCacheable() throws Exception {
		mvc.perform(get("/api/auth/session").with(signedInAs(existingUser())))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(content().json("{\"tier\":\"MEMBER\",\"bypass\":false}"));
	}

	@Test
	void givenDisabledUser_whenGetSession_then401() throws Exception {
		AppUser user = existingUser();
		setStatus(user.id(), com.vinhnq.api.user.domain.UserStatus.DISABLED);
		mvc.perform(get("/api/auth/session").with(signedInAs(user))).andExpect(status().isUnauthorized());
	}

	@Test
	void givenAnonymous_whenGetProgress_then401Json() throws Exception {
		mvc.perform(get("/api/progress"))
			.andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.error").value("unauthenticated"));
	}

	@Test
	void givenSignedIn_whenGetMe_thenReturnsProfile() throws Exception {
		AppUser user = existingUser();
		mvc.perform(get("/api/me").with(signedInAs(user)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.id").value(user.id()))
			.andExpect(jsonPath("$.email").value(user.email()))
			.andExpect(jsonPath("$.name").value("Test User"))
			.andExpect(jsonPath("$.avatarUrl").value("https://example.com/a.png"));
	}

	@Test
	void givenSignedInButUserRowMissing_whenGetMe_then401() throws Exception {
		mvc.perform(get("/api/me").with(signedInAsId(Long.MAX_VALUE)))
			.andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.error").value("unauthenticated"));
	}

	@Test
	void givenAnyRequest_whenResponds_thenIssuesJsReadableXsrfCookie() throws Exception {
		var response = mvc.perform(get("/api/me")).andReturn().getResponse();
		Cookie xsrf = response.getCookie("XSRF-TOKEN");
		assertThat(xsrf).isNotNull();
		assertThat(xsrf.isHttpOnly()).isFalse();
		assertThat(xsrf.getPath()).isEqualTo("/");
	}

	@Test
	void givenAnonymous_whenGetHealth_thenUp() throws Exception {
		mvc.perform(get("/api/actuator/health"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("UP"));
	}

	@Test
	void givenSignedIn_whenGetUnexposedActuatorEndpoint_then404() throws Exception {
		mvc.perform(get("/api/actuator/env").with(signedInAs(existingUser()))).andExpect(status().isNotFound());
	}

	@Test
	void givenSignedIn_whenGetUnknownApiPath_then404ProblemJson() throws Exception {
		mvc.perform(get("/api/does-not-exist").with(signedInAs(existingUser())))
			.andExpect(status().isNotFound())
			.andExpect(content().contentTypeCompatibleWith("application/problem+json"))
			.andExpect(jsonPath("$.status").value(404));
	}

	@Test
	void givenSessionStoredInPostgres_whenLogout_then204AndSessionDeleted() throws Exception {
		AppUser user = existingUser();
		String sessionId = storeSignedInSession(sessions, user);
		Cookie sessionCookie = new Cookie("SESSION",
				Base64.getEncoder().encodeToString(sessionId.getBytes(StandardCharsets.UTF_8)));

		mvc.perform(get("/api/me").cookie(sessionCookie)).andExpect(status().isOk());

		mvc.perform(post("/api/auth/logout").cookie(sessionCookie).with(xsrf())).andExpect(status().isNoContent());

		assertThat(sessions.findById(sessionId)).isNull();
		mvc.perform(get("/api/me").cookie(sessionCookie)).andExpect(status().isUnauthorized());
	}

	@Test
	void givenSignedIn_whenLogoutWithoutCsrf_then403() throws Exception {
		mvc.perform(post("/api/auth/logout").with(signedInAs(existingUser())))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("forbidden"));
	}

	/** What any completed login leaves behind: a JDBC session holding our security context. */
	private static <S extends Session> String storeSignedInSession(SessionRepository<S> repository, AppUser user) {
		S session = repository.createSession();
		session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
				new SecurityContextImpl(SessionAuthentication.of(user.id(), user.role().name())));
		repository.save(session);
		return session.getId();
	}

}
