package com.vinhnq.api.pro.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;

/** GUEST < MEMBER < PRO, computed server-side and reported by /api/auth/session and /api/me. */
class ProTierTest extends ProSupport {

	@Test
	void givenNoSession_whenAskingSession_then401() throws Exception {
		mvc.perform(get("/api/auth/session")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenMember_whenAskingSessionAndMe_thenMemberTierNotCacheable() throws Exception {
		AppUser member = existingUser();
		mvc.perform(get("/api/auth/session").with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", Matchers.containsString("no-store")))
			.andExpect(jsonPath("$.tier").value("MEMBER"))
			.andExpect(jsonPath("$.bypass").value(false));
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("MEMBER"))
			.andExpect(jsonPath("$.proExpiresAt").doesNotExist());
	}

	@Test
	void givenActiveEntitlement_thenPro_andExpiredOrRevokedOrFutureIsMember() throws Exception {
		AppUser pro = existingUser();
		Instant end = Instant.now().plus(Duration.ofDays(30));
		grant(pro, end);
		mvc.perform(get("/api/auth/session").with(signedInAs(pro))).andExpect(jsonPath("$.tier").value("PRO"));
		getAs(pro, "/api/me").andExpect(jsonPath("$.tier").value("PRO"))
			.andExpect(jsonPath("$.proSource").value("MANUAL"))
			.andExpect(jsonPath("$.proExpiresAt").isNotEmpty());

		jdbc.update("update entitlement set starts_at = now() - interval '40 days', expires_at = now() - interval '1 second' where user_id = ?", pro.id());
		mvc.perform(get("/api/auth/session").with(signedInAs(pro))).andExpect(jsonPath("$.tier").value("MEMBER"));

		AppUser revoked = proUser();
		jdbc.update("update entitlement set revoked_at = now() where user_id = ?", revoked.id());
		mvc.perform(get("/api/auth/session").with(signedInAs(revoked))).andExpect(jsonPath("$.tier").value("MEMBER"));

		AppUser future = existingUser();
		jdbc.update("insert into entitlement (user_id, source, starts_at) values (?, 'MANUAL', now() + interval '1 day')", future.id());
		mvc.perform(get("/api/auth/session").with(signedInAs(future))).andExpect(jsonPath("$.tier").value("MEMBER"));
	}

	@Test
	void givenChainedPaidPeriods_thenMeReportsTheEndOfTheWholePeriod() throws Exception {
		AppUser user = existingUser();
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'PAYMENT', now() - interval '1 day', now() + interval '10 days')", user.id());
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) select user_id, 'PAYMENT', expires_at, expires_at + interval '30 days' from entitlement where user_id = ?", user.id());
		String expires = read(getAs(user, "/api/me"), "$.proExpiresAt");
		org.assertj.core.api.Assertions.assertThat(Instant.parse(expires))
			.isAfter(Instant.now().plus(Duration.ofDays(39)));
	}

	@Test
	void givenAdminOrOwner_thenBypassPro_butEditorIsMember() throws Exception {
		for (SystemRole role : new SystemRole[] { SystemRole.ADMIN, SystemRole.OWNER }) {
			mvc.perform(get("/api/auth/session").with(signedInAs(existingUser(role))))
				.andExpect(jsonPath("$.tier").value("PRO"))
				.andExpect(jsonPath("$.bypass").value(true));
		}
		mvc.perform(get("/api/auth/session").with(signedInAs(existingUser(SystemRole.EDITOR))))
			.andExpect(jsonPath("$.tier").value("MEMBER"));
	}

}
