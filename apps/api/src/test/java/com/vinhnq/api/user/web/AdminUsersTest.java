package com.vinhnq.api.user.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.shared.security.SessionAuthentication;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import com.vinhnq.api.user.domain.UserStatus;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextImpl;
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
		AppUser older = named("Older " + tag, SystemRole.EDITOR);
		AppUser newer = named("Newer " + tag, SystemRole.EDITOR);
		named("Member " + tag, SystemRole.MEMBER);
		AppUser disabled = named("Disabled " + tag, SystemRole.EDITOR);
		setStatus(disabled.id(), UserStatus.DISABLED);
		jdbc.update("update app_user set last_login_at = now() - interval '1 day' where id = ?", older.id());

		mvc.perform(get("/api/admin/users").with(signedInAs(existingUser(SystemRole.ADMIN)))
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
	void givenPageSizeUpTo1000_whenListing_thenOkAndOver1000Is400() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		mvc.perform(get("/api/admin/users").with(signedInAs(admin)).param("size", "1000")).andExpect(status().isOk());
		mvc.perform(get("/api/admin/users").with(signedInAs(admin)).param("size", "1001"))
			.andExpect(status().isBadRequest());
	}

	// --- role rules

	@Test
	void givenAdmin_whenGrantingAdmin_then403() throws Exception {
		AppUser member = existingUser();

		change(existingUser(SystemRole.ADMIN), member, "{\"role\":\"ADMIN\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("You cannot assign the role ADMIN: its rank must be below yours (80)"));
	}

	@Test
	void givenAdmin_whenGrantingEditor_thenChangedAndAudited() throws Exception {
		AppUser member = existingUser();

		change(existingUser(SystemRole.ADMIN), member, "{\"role\":\"EDITOR\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.role").value("EDITOR"));
		assertThat(auditRows("user.role", "user:" + member.id())).isEqualTo(1);
	}

	@Test
	void givenOwner_whenGrantingAdmin_thenChanged() throws Exception {
		AppUser member = existingUser();

		change(existingUser(SystemRole.OWNER), member, "{\"role\":\"ADMIN\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.role").value("ADMIN"));
	}

	@Test
	void givenAdmin_whenChangingAnotherAdmin_then403() throws Exception {
		change(existingUser(SystemRole.ADMIN), existingUser(SystemRole.ADMIN), "{\"role\":\"MEMBER\"}")
			.andExpect(status().isForbidden());
	}

	@Test
	void givenAnyone_whenDemotingOrDisablingOwner_then403() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);

		change(existingUser(SystemRole.OWNER), owner, "{\"role\":\"MEMBER\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("An OWNER account cannot be changed"));
		change(existingUser(SystemRole.ADMIN), owner, "{\"status\":\"DISABLED\"}").andExpect(status().isForbidden());
		assertThat(users.requireBySub(owner.googleSub()).role().key()).isEqualTo("OWNER");
	}

	@Test
	void givenOwner_whenGrantingOwner_then403() throws Exception {
		change(existingUser(SystemRole.OWNER), existingUser(), "{\"role\":\"OWNER\"}").andExpect(status().isForbidden());
	}

	@Test
	void givenAdmin_whenChangingSelf_then403() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);

		change(admin, admin, "{\"status\":\"DISABLED\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("You cannot change your own account"));
	}

	@Test
	void givenUnknownUser_whenPatching_then404() throws Exception {
		mvc.perform(patch("/api/admin/users/999999999").with(signedInAs(existingUser(SystemRole.ADMIN)))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"role\":\"EDITOR\"}")).andExpect(status().isNotFound());
	}

	@Test
	void givenEmptyChange_whenPatching_then400() throws Exception {
		change(existingUser(SystemRole.ADMIN), existingUser(), "{}").andExpect(status().isBadRequest());
	}

	// --- disabling

	@Test
	void givenUserWithStoredSession_whenDisabled_thenSessionDeletedAndNextRequest401() throws Exception {
		AppUser target = existingUser();
		String sessionId = storeSignedInSession(sessions, target);
		Cookie cookie = new Cookie("SESSION", Base64.getEncoder()
			.encodeToString(sessionId.getBytes(StandardCharsets.UTF_8)));
		mvc.perform(get("/api/me").cookie(cookie)).andExpect(status().isOk());

		change(existingUser(SystemRole.ADMIN), target, "{\"status\":\"DISABLED\"}").andExpect(status().isOk())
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

		change(existingUser(SystemRole.OWNER), user, "{\"role\":\"ADMIN\"}").andExpect(status().isOk());

		mvc.perform(get("/api/admin/users").with(signedInAs(user))).andExpect(status().isOk());
	}

	private AppUser named(String name, SystemRole role) {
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

	/** What any completed login leaves behind: a JDBC session holding our security context. */
	private static <S extends Session> String storeSignedInSession(SessionRepository<S> repository, AppUser user) {
		S session = repository.createSession();
		session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
				new SecurityContextImpl(SessionAuthentication.of(user.id(), user.role().name())));
		repository.save(session);
		return session.getId();
	}

}
