package com.vinhnq.api.invite.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.invite.domain.InviteToken;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class InvitesTest extends IntegrationTestSupport {

	@Test
	void givenAdmin_whenInvitingMember_then201WithLinkExpiringIn7DaysAndAudit() throws Exception {
		String email = uniqueEmail();
		String body = invite(existingUser(SystemRole.ADMIN), email.toUpperCase(), "MEMBER").andExpect(status().isCreated())
			.andExpect(jsonPath("$.email").value(email))
			.andExpect(jsonPath("$.role").value("MEMBER"))
			.andExpect(jsonPath("$.expiresAt").isNotEmpty())
			.andReturn()
			.getResponse()
			.getContentAsString();

		String link = JsonPath.read(body, "$.link");
		assertThat(link).matches("http://localhost:3000/invite/[A-Za-z0-9_-]{43}");
		Integer days = jdbc.queryForObject(
				"select extract(day from expires_at - created_at)::int from invite where id = ?::uuid", Integer.class,
				(String) JsonPath.read(body, "$.id"));
		assertThat(days).isEqualTo(7);
		assertThat(auditRows("invite.create", "invite:" + JsonPath.read(body, "$.id"))).isEqualTo(1);
	}

	@Test
	void givenCreatedInvite_whenReadingDatabase_thenOnlySha256OfTokenIsStored() throws Exception {
		String body = invite(existingUser(SystemRole.ADMIN), uniqueEmail(), "MEMBER").andReturn()
			.getResponse()
			.getContentAsString();
		String token = tokenOf(body);

		Map<String, Object> row = jdbc.queryForMap("select * from invite where id = ?::uuid",
				(String) JsonPath.read(body, "$.id"));
		assertThat(row.values()).noneSatisfy(value -> assertThat(String.valueOf(value)).contains(token));
		assertThat(row.get("token_hash")).isEqualTo(new InviteToken(token).hash());
	}

	@Test
	void givenAdmin_whenInvitingAdmin_then403() throws Exception {
		invite(existingUser(SystemRole.ADMIN), uniqueEmail(), "ADMIN").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("You cannot assign the role ADMIN: its rank must be below yours (80)"));
	}

	@Test
	void givenOwner_whenInvitingAdmin_then201() throws Exception {
		invite(existingUser(SystemRole.OWNER), uniqueEmail(), "ADMIN").andExpect(status().isCreated());
	}

	@Test
	void givenOwner_whenInvitingOwner_then403() throws Exception {
		invite(existingUser(SystemRole.OWNER), uniqueEmail(), "OWNER").andExpect(status().isForbidden());
	}

	@Test
	void givenEmailOfActiveUser_whenInviting_then409() throws Exception {
		AppUser existing = existingUser();

		invite(existingUser(SystemRole.ADMIN), existing.email(), "EDITOR").andExpect(status().isConflict());
	}

	@Test
	void givenInvalidEmail_whenInviting_then400() throws Exception {
		invite(existingUser(SystemRole.ADMIN), "not-an-email", "MEMBER").andExpect(status().isBadRequest());
	}

	@Test
	void givenPendingInvite_whenReinvitingSameEmail_thenOldOneIsRevoked() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		String email = uniqueEmail();
		String first = invite(admin, email, "MEMBER").andReturn().getResponse().getContentAsString();
		String second = invite(admin, email, "EDITOR").andReturn().getResponse().getContentAsString();

		mvc.perform(get("/api/invites/" + tokenOf(first))).andExpect(status().isGone());
		mvc.perform(get("/api/invites/" + tokenOf(second))).andExpect(status().isOk());
		String revokedList = mvc.perform(get("/api/admin/invites").with(signedInAs(admin)).param("status", "revoked"))
			.andReturn()
			.getResponse()
			.getContentAsString();
		List<String> revokedIds = JsonPath.read(revokedList, "$.items[*].id");
		assertThat(revokedIds).contains((String) JsonPath.read(first, "$.id"))
			.doesNotContain((String) JsonPath.read(second, "$.id"));
	}

	@Test
	void givenInvites_whenListingByStatus_thenFilteredNewestFirst() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		String older = idOf(invite(admin, uniqueEmail(), "MEMBER"));
		String newer = idOf(invite(admin, uniqueEmail(), "MEMBER"));
		String expired = idOf(invite(admin, uniqueEmail(), "MEMBER"));
		jdbc.update("update invite set expires_at = now() - interval '1 second' where id = ?::uuid", expired);

		String pending = mvc.perform(get("/api/admin/invites").with(signedInAs(admin)).param("status", "pending"))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		List<String> ids = JsonPath.read(pending, "$.items[*].id");
		assertThat(ids).doesNotContain(expired);
		assertThat(ids.indexOf(newer)).isLessThan(ids.indexOf(older));
		mvc.perform(get("/api/admin/invites").with(signedInAs(admin)).param("status", "expired"))
			.andExpect(jsonPath("$.items[?(@.id == '" + expired + "')].status").value("EXPIRED"))
			.andExpect(jsonPath("$.items[?(@.id == '" + expired + "')].invitedBy").value(Math.toIntExact(admin.id())))
			.andExpect(jsonPath("$.items[?(@.id == '" + expired + "')].invitedByEmail").value(admin.email()));
		mvc.perform(get("/api/admin/invites").with(signedInAs(admin)).param("status", "bogus"))
			.andExpect(status().isBadRequest());
	}

	@Test
	void givenPendingInvite_whenRevoked_then204AndPublicPreviewIs410AndAudited() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		String body = invite(admin, uniqueEmail(), "MEMBER").andReturn().getResponse().getContentAsString();
		String id = JsonPath.read(body, "$.id");

		mvc.perform(delete("/api/admin/invites/" + id).with(signedInAs(admin)).with(xsrf()))
			.andExpect(status().isNoContent());

		mvc.perform(get("/api/invites/" + tokenOf(body))).andExpect(status().isGone());
		assertThat(auditRows("invite.revoke", "invite:" + id)).isEqualTo(1);
	}

	@Test
	void givenPendingInvite_whenAnonymousPreviews_thenMaskedEmailRoleAndExpiry() throws Exception {
		String body = invite(existingUser(SystemRole.ADMIN), "nam.nguyen@gmail.com", "EDITOR").andReturn()
			.getResponse()
			.getContentAsString();

		mvc.perform(get("/api/invites/" + tokenOf(body)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.email").value("n***@gmail.com"))
			.andExpect(jsonPath("$.role").value("EDITOR"))
			.andExpect(jsonPath("$.expiresAt").isNotEmpty());
	}

	@Test
	void givenUnknownOrMalformedToken_whenPreviewing_then404() throws Exception {
		mvc.perform(get("/api/invites/" + InviteToken.generate().value())).andExpect(status().isNotFound());
		mvc.perform(get("/api/invites/short")).andExpect(status().isNotFound());
	}

	@Test
	void givenExpiredInvite_whenPreviewing_then410() throws Exception {
		String body = invite(existingUser(SystemRole.ADMIN), uniqueEmail(), "MEMBER").andReturn()
			.getResponse()
			.getContentAsString();
		jdbc.update("update invite set expires_at = now() - interval '1 second' where id = ?::uuid",
				(String) JsonPath.read(body, "$.id"));

		mvc.perform(get("/api/invites/" + tokenOf(body))).andExpect(status().isGone())
			.andExpect(jsonPath("$.detail").value("This invite is expired"));
	}

	@Test
	void givenAcceptedInvite_whenPreviewingOrRevoking_then410And409() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		String body = invite(admin, uniqueEmail(), "MEMBER").andReturn().getResponse().getContentAsString();
		String id = JsonPath.read(body, "$.id");
		jdbc.update("update invite set accepted_at = now(), accepted_by = ? where id = ?::uuid", admin.id(), id);

		mvc.perform(get("/api/invites/" + tokenOf(body))).andExpect(status().isGone());
		mvc.perform(delete("/api/admin/invites/" + id).with(signedInAs(admin)).with(xsrf()))
			.andExpect(status().isConflict());
	}

	private ResultActions invite(AppUser actor, String email, String role) throws Exception {
		return mvc.perform(post("/api/admin/invites").with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"" + email + "\",\"role\":\"" + role + "\"}"));
	}

	private static String idOf(ResultActions created) throws Exception {
		return JsonPath.read(created.andReturn().getResponse().getContentAsString(), "$.id");
	}

	private static String tokenOf(String createdBody) {
		String link = JsonPath.read(createdBody, "$.link");
		return link.substring(link.lastIndexOf('/') + 1);
	}

}
