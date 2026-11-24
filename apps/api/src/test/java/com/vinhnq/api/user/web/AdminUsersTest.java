package com.vinhnq.api.user.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import com.vinhnq.api.user.domain.Role;
import com.vinhnq.api.user.domain.UserStatus;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;
import org.springframework.test.web.servlet.ResultActions;

class AdminUsersTest extends IntegrationTestSupport {

	@Autowired
	JdbcIndexedSessionRepository sessions;

	// --- listing

	@Test
	void givenUsers_whenAdminFiltersByQueryRoleAndStatus_thenOnlyMatchesNewestLoginFirst() throws Exception {
		String tag = UUID.randomUUID().toString().substring(0, 8);
		AppUser older = named("Older " + tag, Role.EDITOR);
		AppUser newer = named("Newer " + tag, Role.EDITOR);
		named("Member " + tag, Role.MEMBER);
		AppUser disabled = named("Disabled " + tag, Role.EDITOR);
		setStatus(disabled.id(), UserStatus.DISABLED);
		jdbc.update("update app_user set last_login_at = now() - interval '1 day' where id = ?", older.id());

		mvc.perform(get("/api/admin/users").with(signedInAs(existingUser(Role.ADMIN)))
			.param("query", tag.toUpperCase())
			.param("role", "EDITOR")
			.param("status", "ACTIVE"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.total").value(2))
			.andExpect(jsonPath("$.items", hasSize(2)))
			.andExpect(jsonPath("$.items[0].id").value(newer.id()))
			.andExpect(jsonPath("$.items[1].id").value(older.id()))
			.andExpect(jsonPath("$.items[0].role").value("EDITOR"))
			.andExpect(jsonPath("$.items[0].lastLoginAt").isNotEmpty());
	}

	@Test
	void givenPageSizeOver100_whenListing_then400() throws Exception {
		mvc.perform(get("/api/admin/users").with(signedInAs(existingUser(Role.ADMIN))).param("size", "101"))
			.andExpect(status().isBadRequest());
	}

	// --- role rules

	@Test
	void givenAdmin_whenGrantingAdmin_then403() throws Exception {
		AppUser member = existingUser();

		change(existingUser(Role.ADMIN), member, "{\"role\":\"ADMIN\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("Only the owner can grant ADMIN"));
	}

	@Test
	void givenAdmin_whenGrantingEditor_thenChangedAndAudited() throws Exception {
		AppUser member = existingUser();

		change(existingUser(Role.ADMIN), member, "{\"role\":\"EDITOR\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.role").value("EDITOR"));
		assertThat(auditRows("user.role", "user:" + member.id())).isEqualTo(1);
	}

	@Test
	void givenOwner_whenGrantingAdmin_thenChanged() throws Exception {
		AppUser member = existingUser();

		change(existingUser(Role.OWNER), member, "{\"role\":\"ADMIN\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.role").value("ADMIN"));
	}

	@Test
	void givenAdmin_whenChangingAnotherAdmin_then403() throws Exception {
		change(existingUser(Role.ADMIN), existingUser(Role.ADMIN), "{\"role\":\"MEMBER\"}")
			.andExpect(status().isForbidden());
	}

	@Test
	void givenAnyone_whenDemotingOrDisablingOwner_then403() throws Exception {
		AppUser owner = existingUser(Role.OWNER);

		change(existingUser(Role.OWNER), owner, "{\"role\":\"MEMBER\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("An OWNER account cannot be changed"));
		change(existingUser(Role.ADMIN), owner, "{\"status\":\"DISABLED\"}").andExpect(status().isForbidden());
		assertThat(users.requireBySub(owner.googleSub()).role()).isEqualTo(Role.OWNER);
	}

	@Test
	void givenOwner_whenGrantingOwner_then403() throws Exception {
		change(existingUser(Role.OWNER), existingUser(), "{\"role\":\"OWNER\"}").andExpect(status().isForbidden());
	}

	@Test
	void givenAdmin_whenChangingSelf_then403() throws Exception {
		AppUser admin = existingUser(Role.ADMIN);

		change(admin, admin, "{\"status\":\"DISABLED\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("You cannot change your own account"));
	}

	@Test
	void givenUnknownUser_whenPatching_then404() throws Exception {
		mvc.perform(patch("/api/admin/users/999999999").with(signedInAs(existingUser(Role.ADMIN)))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"role\":\"EDITOR\"}")).andExpect(status().isNotFound());
	}

	@Test
	void givenEmptyChange_whenPatching_then400() throws Exception {
		change(existingUser(Role.ADMIN), existingUser(), "{}").andExpect(status().isBadRequest());
	}

	// --- disabling

	@Test
	void givenUserWithStoredSession_whenDisabled_thenSessionDeletedAndNextRequest401() throws Exception {
		AppUser target = existingUser();
		String sessionId = storeSignedInSession(sessions, target);
		Cookie cookie = new Cookie("SESSION", Base64.getEncoder()
			.encodeToString(sessionId.getBytes(StandardCharsets.UTF_8)));
		mvc.perform(get("/api/me").cookie(cookie)).andExpect(status().isOk());

		change(existingUser(Role.ADMIN), target, "{\"status\":\"DISABLED\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("DISABLED"));

		assertThat(sessions.findById(sessionId)).isNull();
		mvc.perform(get("/api/me").cookie(cookie)).andExpect(status().isUnauthorized());
		assertThat(auditRows("user.status", "user:" + target.id())).isEqualTo(1);
	}

	@Test
	void givenDisabledUserStillHoldingAuthentication_whenAnyRequest_then401() throws Exception {
		AppUser target = existingUser();
		setStatus(target.id(), UserStatus.DISABLED);

		mvc.perform(get("/api/me").with(signedInAs(target))).andExpect(status().isUnauthorized());
	}

	@Test
	void givenRoleChanged_whenUserMakesNextRequest_thenNewRoleApplies() throws Exception {
		AppUser user = existingUser();
		mvc.perform(get("/api/admin/users").with(signedInAs(user))).andExpect(status().isForbidden());

		change(existingUser(Role.OWNER), user, "{\"role\":\"ADMIN\"}").andExpect(status().isOk());

		mvc.perform(get("/api/admin/users").with(signedInAs(user))).andExpect(status().isOk());
	}

	private AppUser named(String name, Role role) {
		String sub = UUID.randomUUID().toString();
		AppUser user = users.upsert(new GoogleProfile(sub, uniqueEmail(), name, null, true));
		setRole(user.id(), role);
		return users.requireBySub(sub);
	}

	private ResultActions change(AppUser actor, AppUser target, String json) throws Exception {
		return mvc.perform(patch("/api/admin/users/" + target.id()).with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private static <S extends Session> String storeSignedInSession(SessionRepository<S> repository, AppUser user) {
		Instant now = Instant.now();
		OidcIdToken idToken = OidcIdToken.withTokenValue("id-token")
			.subject(user.googleSub())
			.issuedAt(now)
			.expiresAt(now.plusSeconds(3600))
			.build();
		var principal = new DefaultOidcUser(AuthorityUtils.createAuthorityList("OIDC_USER"), idToken);
		S session = repository.createSession();
		session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
				new SecurityContextImpl(new OAuth2AuthenticationToken(principal, principal.getAuthorities(), "google")));
		repository.save(session);
		return session.getId();
	}

}
