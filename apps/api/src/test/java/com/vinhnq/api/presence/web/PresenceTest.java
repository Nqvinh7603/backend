package com.vinhnq.api.presence.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.presence.application.PresenceService;
import com.vinhnq.api.presence.application.PresenceService.Outcome;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.shared.security.SessionAuthentication;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;

/**
 * Given the signed-in web app sends a heartbeat every ~60 s while the tab is visible, Then at most one write per user
 * per heartbeat (~a minute) is stored, a member counts as online for 2 minutes, the public endpoint returns only a cached count of
 * online members, the owner acting as a member records nothing, and the admin people table can filter by it.
 */
class PresenceTest extends IntegrationTestSupport {

	@Autowired
	PresenceService presence;

	@Autowired
	JdbcIndexedSessionRepository sessions;

	private Instant stored(long userId) {
		return jdbc.queryForList("select last_seen_at from user_presence where user_id = ?", Timestamp.class, userId)
			.stream()
			.findFirst()
			.map(Timestamp::toInstant)
			.orElse(null);
	}

	private void seen(AppUser user, String ago) {
		jdbc.update("insert into user_presence (user_id, last_seen_at) values (?, now() - ?::interval)"
				+ " on conflict (user_id) do update set last_seen_at = excluded.last_seen_at", user.id(), ago);
	}

	@Test
	void givenMember_whenHeartbeat_then204AndStored_andRepeatsWithinAMinuteAreThrottled() throws Exception {
		AppUser member = existingUser();
		mvc.perform(post(PresenceController.HEARTBEAT_PATH).with(signedInAs(member)).with(xsrf()))
			.andExpect(status().isNoContent());
		assertThat(stored(member.id())).isNotNull();

		Instant t0 = Instant.now().plus(1, ChronoUnit.HOURS).truncatedTo(ChronoUnit.SECONDS);
		assertThat(presence.heartbeat(member.id(), t0)).isEqualTo(Outcome.RECORDED);
		assertThat(presence.heartbeat(member.id(), t0.plusSeconds(30))).isEqualTo(Outcome.THROTTLED);
		assertThat(presence.heartbeat(member.id(), t0.plusSeconds(49))).isEqualTo(Outcome.THROTTLED);
		assertThat(stored(member.id())).isEqualTo(t0);
		// The next 60 s heartbeat, even a little early, is stored.
		assertThat(presence.heartbeat(member.id(), t0.plusSeconds(58))).isEqualTo(Outcome.RECORDED);
		assertThat(stored(member.id())).isEqualTo(t0.plusSeconds(58));
		// A clock going backwards never moves the stored time back.
		assertThat(presence.heartbeat(member.id(), t0)).isEqualTo(Outcome.THROTTLED);
		jdbc.update("delete from user_presence where user_id = ?", member.id());
	}

	@Test
	void givenGuest_whenHeartbeat_then401() throws Exception {
		mvc.perform(post(PresenceController.HEARTBEAT_PATH).with(xsrf())).andExpect(status().isUnauthorized());
	}

	@Test
	void givenHeartbeatsAtDifferentAges_whenCounting_thenOnlyActiveMembersWithinTwoMinutes() {
		long before = presence.countOnline(Instant.now());
		AppUser recent = existingUser();
		AppUser stale = existingUser();
		AppUser staff = existingUser(SystemRole.ADMIN);
		AppUser disabled = existingUser();
		seen(recent, "90 seconds");
		seen(stale, "3 minutes");
		seen(staff, "10 seconds");
		seen(disabled, "10 seconds");
		setStatus(disabled.id(), UserStatus.DISABLED);
		assertThat(presence.countOnline(Instant.now())).isEqualTo(before + 1);
	}

	@Test
	void givenGuest_whenReadingOnlineCount_thenCountOnly_cachedAndPublic() throws Exception {
		long count = presence.countOnline(Instant.now());
		mvc.perform(get(PresenceController.ONLINE_PATH))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.count").value(count))
			.andExpect(jsonPath("$.length()").value(1))
			.andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("public")));
		// Another member comes online: the cached figure stays until the cache expires (≤ 60 s).
		seen(existingUser(), "5 seconds");
		mvc.perform(get(PresenceController.ONLINE_PATH)).andExpect(jsonPath("$.count").value(count));
		clearCaches();
		mvc.perform(get(PresenceController.ONLINE_PATH)).andExpect(jsonPath("$.count").value(count + 1));
	}

	@Test
	void givenOwnerImpersonatingMember_whenHeartbeat_thenNothingStoredNorAudited() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser member = existingUser();
		Cookie acting = mvc.perform(post("/api/admin/people/" + member.id() + "/impersonate").cookie(session(owner))
			.with(xsrf())).andExpect(status().isOk()).andReturn().getResponse().getCookie("SESSION");

		mvc.perform(post(PresenceController.HEARTBEAT_PATH).cookie(acting).with(xsrf()))
			.andExpect(status().isNoContent());
		assertThat(stored(member.id())).isNull();
		assertThat(stored(owner.id())).isNull();
		assertThat(auditRows("impersonation.write", "user:" + member.id())).isZero();
	}

	@Test
	void givenOnlineAndOfflinePeople_whenAdminFiltersOnline_thenOnlyOnlineRows_andSummaryCountsThem() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser online = existingUser();
		AppUser earlier = existingUser();
		AppUser offline = existingUser();
		seen(online, "30 seconds");
		seen(earlier, "100 seconds");
		seen(offline, "10 minutes");

		mvc.perform(get("/api/admin/people?size=1000").with(signedInAs(owner)))
			.andExpect(jsonPath("$.items[?(@.id == " + offline.id() + ")].online").value(false))
			.andExpect(jsonPath("$.items[?(@.id == " + offline.id() + ")].presenceAt").isNotEmpty())
			.andExpect(jsonPath("$.items[?(@.id == " + online.id() + ")].online").value(true));

		String body = mvc.perform(get("/api/admin/people?online=true&size=1000").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(body).contains("\"id\":" + online.id() + ",").contains("\"id\":" + earlier.id() + ",")
			.doesNotContain("\"id\":" + offline.id() + ",");
		// Most recent heartbeat first.
		assertThat(body.indexOf("\"id\":" + online.id() + ",")).isLessThan(body.indexOf("\"id\":" + earlier.id() + ","));

		mvc.perform(get("/api/admin/people/" + online.id() + "/detail").with(signedInAs(owner)))
			.andExpect(jsonPath("$.account.online").value(true))
			.andExpect(jsonPath("$.account.presenceAt").isNotEmpty());
		mvc.perform(get("/api/admin/summary").with(signedInAs(owner)))
			.andExpect(jsonPath("$.usersOnline").isNumber());
	}

	private Cookie session(AppUser owner) {
		org.springframework.session.Session session = sessions.createSession();
		session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
				new SecurityContextImpl(SessionAuthentication.of(owner.id(), "OWNER")));
		saveSession(session);
		return new Cookie("SESSION",
				Base64.getEncoder().encodeToString(session.getId().getBytes(StandardCharsets.UTF_8)));
	}

	@SuppressWarnings({ "unchecked", "rawtypes" })
	private void saveSession(org.springframework.session.Session session) {
		((org.springframework.session.SessionRepository) sessions).save(session);
	}

}
