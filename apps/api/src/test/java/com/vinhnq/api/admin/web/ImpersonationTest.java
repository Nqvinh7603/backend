package com.vinhnq.api.admin.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.shared.security.ImpersonationRules;
import com.vinhnq.api.shared.security.SessionAuthentication;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/** The owner signs in as a member: who may, what is blocked, what is audited, expiry and session rotation. */
@Import(ImpersonationTest.ClockConfig.class)
class ImpersonationTest extends IntegrationTestSupport {

	@TestConfiguration(proxyBeanMethods = false)
	static class ClockConfig {

		@Bean
		@Primary
		MovableClock movableClock() {
			return new MovableClock();
		}

	}

	/** System time plus an offset the test moves forward. */
	static final class MovableClock extends Clock {

		private final AtomicReference<Duration> offset = new AtomicReference<>(Duration.ZERO);

		void advance(Duration by) {
			offset.updateAndGet(d -> d.plus(by));
		}

		void reset() {
			offset.set(Duration.ZERO);
		}

		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

		@Override
		public Instant instant() {
			return Instant.now().plus(offset.get());
		}

	}

	@Autowired
	MovableClock clock;

	@Autowired
	JdbcIndexedSessionRepository sessions;

	@Autowired
	@Qualifier("requestMappingHandlerMapping")
	RequestMappingHandlerMapping mappings;

	private AppUser owner;

	private AppUser member;

	@BeforeEach
	void setUp() {
		owner = existingUser(SystemRole.OWNER);
		member = existingUser();
	}

	@AfterEach
	void resetClock() {
		clock.reset();
	}

	// --- who may start

	@Test
	void givenGuest_whenStarting_then401() throws Exception {
		mvc.perform(post(startPath(member)).with(xsrf())).andExpect(status().isUnauthorized());
	}

	@ParameterizedTest
	@CsvSource({ "ADMIN", "EDITOR", "MEMBER" })
	void givenNonOwner_whenStarting_then403(SystemRole role) throws Exception {
		mvc.perform(post(startPath(member)).with(signedInAs(existingUser(role))).with(xsrf()))
			.andExpect(status().isForbidden());
		assertThat(auditRows("impersonation.start", "user:" + member.id())).isZero();
	}

	@Test
	void givenOwnerWithoutCsrfToken_whenStarting_then403() throws Exception {
		mvc.perform(post(startPath(member)).cookie(ownerSession())).andExpect(status().isForbidden());
		assertThat(auditRows("impersonation.start", "user:" + member.id())).isZero();
	}

	@Test
	void givenStaffDisabledOrSelfTarget_whenOwnerStarts_then403AndNoAudit() throws Exception {
		AppUser otherOwner = existingUser(SystemRole.OWNER);
		AppUser admin = existingUser(SystemRole.ADMIN);
		AppUser editor = existingUser(SystemRole.EDITOR);
		AppUser disabled = existingUser();
		setStatus(disabled.id(), UserStatus.DISABLED);
		for (AppUser target : List.of(otherOwner, admin, editor, disabled, owner)) {
			start(ownerSession(), target).andExpect(status().isForbidden());
			assertThat(auditRows("impersonation.start", "user:" + target.id())).as(target.email()).isZero();
		}
		start(ownerSession(), 9_999_999L).andExpect(status().isNotFound());
	}

	// --- while impersonating

	@Test
	void givenOwnerStarts_thenNewSessionIdAndMeIsTheMemberWithImpersonationField() throws Exception {
		Cookie ownerCookie = ownerSession();
		MvcResult started = start(ownerCookie, member).andExpect(status().isOk())
			.andExpect(jsonPath("$.by").value(owner.id()))
			.andExpect(jsonPath("$.targetId").value(member.id()))
			.andReturn();
		Cookie acting = started.getResponse().getCookie("SESSION");
		assertThat(acting).isNotNull();
		assertThat(acting.getValue()).isNotEqualTo(ownerCookie.getValue());
		assertThat(started.getResponse().getCookie("sr_imp").getValue()).isEqualTo("1");
		assertThat(auditRows("impersonation.start", "user:" + member.id())).isEqualTo(1);

		mvc.perform(get("/api/me").cookie(acting))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.id").value(member.id()))
			.andExpect(jsonPath("$.email").value(member.email()))
			.andExpect(jsonPath("$.role.key").value("MEMBER"))
			.andExpect(jsonPath("$.permissions").isEmpty())
			.andExpect(jsonPath("$.impersonation.by").value(owner.id()))
			.andExpect(jsonPath("$.impersonation.targetId").value(member.id()))
			.andExpect(jsonPath("$.impersonation.startedAt").isNotEmpty())
			.andExpect(jsonPath("$.impersonation.expiresAt").isNotEmpty())
			// The owner never answers the member's marketing-consent prompt.
			.andExpect(jsonPath("$.marketingPrompt").value(false));
		// The old id is gone (fixation): it is no session any more.
		mvc.perform(get("/api/me").cookie(ownerCookie)).andExpect(status().isUnauthorized());
	}

	@ParameterizedTest(name = "{0} {1}")
	@CsvSource({ "PUT, /api/me/preferences", "POST, /api/me/ide-tokens", "DELETE, /api/me/ide-tokens/1",
			"POST, /api/me/account/password", "DELETE, /api/me/account", "POST, /api/me/account/email",
			"POST, /api/pro/orders", "POST, /api/pro/orders/SR123/claim", "POST, /api/pro/orders/SR123/cancel",
			"POST, /api/pro/requests", "DELETE, /api/pro/requests/current", "POST, /api/comments",
			"PATCH, /api/comments/1", "POST, /api/contributions", "PUT, /api/me/profile",
			"POST, /api/newsletter/unsubscribe", "GET, /api/admin/people", "GET, /api/admin/audit",
			"POST, /api/admin/invites", "PATCH, /api/admin/users/1", "POST, /api/auth/login",
			"POST, /api/auth/register", "PUT, /api/me/marketing", "POST, /api/me/marketing/dismiss",
			"GET, /api/pro/vouchers/SPRING50", "POST, /api/admin/pro/vouchers", "PUT, /api/admin/banners/1" })
	void givenImpersonating_whenBlockedRoute_then403ImpersonationBlockedAndAudited(String method, String path)
			throws Exception {
		Cookie acting = actingCookie();
		mvc.perform(request(HttpMethod.valueOf(method), path).cookie(acting)
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{}"))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("impersonation_blocked"));
		Integer rows = jdbc.queryForObject("""
				select count(*) from audit_log where action = 'impersonation.write' and target = ? and actor_id = ?
				and detail->>'method' = ? and detail->>'path' = ? and (detail->>'blocked')::boolean
				and (detail->>'ownerId')::bigint = ? and (detail->>'userId')::bigint = ?
				""", Integer.class, "user:" + member.id(), owner.id(), method, path, owner.id(), member.id());
		assertThat(rows).isEqualTo(1);
	}

	@Test
	void givenImpersonating_whenOwnerStartsAgain_thenBlockedAsAdminEndpoint() throws Exception {
		AppUser other = existingUser();
		start(actingCookie(), other).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("impersonation_blocked"));
		assertThat(auditRows("impersonation.start", "user:" + other.id())).isZero();
	}

	@Test
	void givenImpersonating_whenAllowedWrite_thenWorksAsMemberAndAudited() throws Exception {
		Cookie acting = actingCookie();
		mvc.perform(post("/api/me/boards").cookie(acting)
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"title\":\"Support check\"}")).andExpect(status().isCreated());

		assertThat(jdbc.queryForObject("select count(*) from board where user_id = ? and title = 'Support check'",
				Integer.class, member.id())).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from board where user_id = ?", Integer.class, owner.id()))
			.isZero();
		assertThat(jdbc.queryForObject("""
				select count(*) from audit_log where action = 'impersonation.write' and target = ?
				and detail->>'method' = 'POST' and detail->>'path' = '/api/me/boards'
				and not (detail->>'blocked')::boolean and detail->>'ownerId' is not null and detail->>'title' is null
				""", Integer.class, "user:" + member.id())).isEqualTo(1);
		// Reads are not audited.
		mvc.perform(get("/api/me/boards").cookie(acting)).andExpect(status().isOk());
		assertThat(auditRows("impersonation.write", "user:" + member.id())).isEqualTo(1);
	}

	@Test
	void givenImpersonating_whenFunnelEventsAndTrial_thenNothingCountedButActionsWork() throws Exception {
		Cookie acting = actingCookie();
		mvc.perform(post("/api/funnel/events").cookie(acting)
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"event\":\"upsell_shown\",\"detail\":\"question\"}")).andExpect(status().isNoContent());
		mvc.perform(post("/api/pro/trial/mock").cookie(acting).with(xsrf())).andExpect(status().isOk());

		assertThat(jdbc.queryForObject("select count(*) from funnel_event where user_id = ? and event <> 'signup'",
				Integer.class, member.id())).isZero();
		assertThat(jdbc.queryForObject("select count(*) from pro_trial_use where user_id = ?", Integer.class,
				member.id())).isZero();

		// Control: the member's own session does count.
		mvc.perform(post("/api/funnel/events").with(signedInAs(member))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"event\":\"upsell_shown\",\"detail\":\"question\"}")).andExpect(status().isNoContent());
		assertThat(jdbc.queryForObject("select count(*) from funnel_event where user_id = ? and event <> 'signup'",
				Integer.class, member.id())).isEqualTo(1);
	}

	@Test
	void givenImpersonating_whenWelcomeShownAndAnswered_thenNoWelcomeFunnelEvents_butLevelSaved() throws Exception {
		Cookie acting = actingCookie();
		mvc.perform(post("/api/welcome/shown").cookie(acting).with(xsrf())).andExpect(status().isOk());
		mvc.perform(post("/api/welcome").cookie(acting).with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"level\":\"senior\"}")).andExpect(status().isOk());

		assertThat(jdbc.queryForObject("select count(*) from funnel_event where user_id = ? and event like 'welcome%'",
				Integer.class, member.id())).isZero();
		assertThat(jdbc.queryForObject("select level from onboarding where user_id = ?", String.class, member.id()))
			.isEqualTo("senior");

		// Control: the member's own session counts both.
		mvc.perform(post("/api/welcome/shown").with(signedInAs(member)).with(xsrf())).andExpect(status().isOk());
		mvc.perform(post("/api/welcome").with(signedInAs(member)).with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"level\":\"senior\"}")).andExpect(status().isOk());
		assertThat(jdbc.queryForList("select event || ':' || detail from funnel_event where user_id = ? and event like 'welcome%' order by event",
				String.class, member.id())).containsExactly("welcome_level:senior", "welcome_shown:");
	}

	@Test
	void givenImpersonating_whenNoLoginRecorded_thenLastLoginUnchanged() throws Exception {
		Instant before = jdbc.queryForObject("select last_login_at from app_user where id = ?", Instant.class,
				member.id());
		Cookie acting = actingCookie();
		mvc.perform(get("/api/me").cookie(acting)).andExpect(status().isOk());
		assertThat(jdbc.queryForObject("select last_login_at from app_user where id = ?", Instant.class, member.id()))
			.isEqualTo(before);
	}

	// --- leaving

	@Test
	void givenImpersonating_whenStop_thenOwnerBackWithNewSessionIdAndAudited() throws Exception {
		Cookie acting = actingCookie();
		MvcResult stopped = mvc.perform(post(ImpersonationRules.STOP_PATH).cookie(acting).with(xsrf()))
			.andExpect(status().isNoContent())
			.andReturn();
		Cookie back = stopped.getResponse().getCookie("SESSION");
		assertThat(back).isNotNull();
		assertThat(back.getValue()).isNotEqualTo(acting.getValue());
		assertThat(stopped.getResponse().getCookie("sr_imp").getMaxAge()).isZero();

		mvc.perform(get("/api/me").cookie(back))
			.andExpect(jsonPath("$.id").value(owner.id()))
			.andExpect(jsonPath("$.role.key").value("OWNER"))
			.andExpect(jsonPath("$.impersonation").doesNotExist());
		mvc.perform(get("/api/admin/people").cookie(back)).andExpect(status().isOk());
		assertThat(stopReasons()).containsExactly("stop");
		// Stopping again is harmless.
		mvc.perform(post(ImpersonationRules.STOP_PATH).cookie(back).with(xsrf())).andExpect(status().isNoContent());
		assertThat(stopReasons()).containsExactly("stop");
	}

	@Test
	void givenThirtyMinutesPassed_whenNextRequest_thenOwnerAgainAndExpiryAudited() throws Exception {
		Cookie acting = actingCookie();
		clock.advance(Duration.ofMinutes(29));
		mvc.perform(get("/api/me").cookie(acting)).andExpect(jsonPath("$.id").value(member.id()));

		clock.advance(Duration.ofMinutes(1));
		MvcResult expired = mvc.perform(get("/api/me").cookie(acting))
			.andExpect(status().isOk())
			.andExpect(header().string("X-Impersonation-Ended", "expired"))
			.andExpect(jsonPath("$.id").value(owner.id()))
			.andExpect(jsonPath("$.impersonation").doesNotExist())
			.andReturn();
		Cookie back = expired.getResponse().getCookie("SESSION");
		assertThat(back.getValue()).isNotEqualTo(acting.getValue());
		mvc.perform(get("/api/me").cookie(back)).andExpect(jsonPath("$.id").value(owner.id()));
		assertThat(stopReasons()).containsExactly("expired");
	}

	@Test
	void givenMemberBecomesStaff_whenNextRequest_thenImpersonationEnds() throws Exception {
		Cookie acting = actingCookie();
		setRole(member.id(), SystemRole.EDITOR);
		mvc.perform(get("/api/me").cookie(acting))
			.andExpect(header().string("X-Impersonation-Ended", "invalid"))
			.andExpect(jsonPath("$.id").value(owner.id()));
		assertThat(stopReasons()).containsExactly("invalid");
	}

	@Test
	void givenTwoOwnerSessions_whenOneImpersonates_thenTheOtherStaysTheOwner() throws Exception {
		Cookie other = ownerSession();
		Cookie acting = actingCookie();
		mvc.perform(get("/api/me").cookie(acting)).andExpect(jsonPath("$.id").value(member.id()));
		mvc.perform(get("/api/me").cookie(other))
			.andExpect(jsonPath("$.id").value(owner.id()))
			.andExpect(jsonPath("$.impersonation").doesNotExist());
		mvc.perform(get("/api/admin/people").cookie(other)).andExpect(status().isOk());
		// The impersonating session is still indexed under the owner, so sign-out-everywhere reaches it.
		assertThat(sessions.findByPrincipalName(SessionAuthentication.principalName(owner.id()))).hasSize(2);
		assertThat(sessions.findByPrincipalName(SessionAuthentication.principalName(member.id()))).isEmpty();
	}

	@Test
	void givenOwnerImpersonatedOnce_whenDetailOpened_thenLastImpersonationShown() throws Exception {
		actingCookie();
		mvc.perform(get("/api/admin/people/" + member.id() + "/detail").cookie(ownerSession()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.account.lastImpersonatedAt").isNotEmpty());
	}

	// --- default-deny guard over every mapped route

	/** Every endpoint, present or future, under the sensitive areas is blocked (only listed reads pass). */
	@Test
	void givenEveryMappedRoute_whenUnderASensitiveArea_thenBlocked() {
		Set<String> allowedReads = Set.of("GET /api/pro/orders/current", "GET /api/auth/session",
				"GET /api/auth/turnstile");
		List<String> leaks = new ArrayList<>();
		int checked = 0;
		for (var entry : mappings.getHandlerMethods().entrySet()) {
			RequestMappingInfo info = entry.getKey();
			HandlerMethod handler = entry.getValue();
			Set<org.springframework.web.bind.annotation.RequestMethod> methods = info.getMethodsCondition().getMethods();
			for (String pattern : info.getPatternValues()) {
				String path = pattern.replaceAll("\\{[^}]+}", "1");
				for (var m : methods.isEmpty() ? Set.of(org.springframework.web.bind.annotation.RequestMethod.GET)
						: methods) {
					String route = m.name() + " " + path;
					boolean sensitive = path.startsWith("/api/admin/") || path.startsWith("/api/me/account")
							|| path.startsWith("/api/me/marketing") || path.startsWith("/api/pro/orders")
							|| path.startsWith("/api/pro/vouchers") || path.startsWith("/api/auth/");
					boolean sensitiveWrite = !"GET".equals(m.name()) && (path.startsWith("/api/me/ide-tokens")
							|| path.equals("/api/me/preferences") || path.equals("/api/me/profile")
							|| path.startsWith("/api/me/referral") || path.startsWith("/api/newsletter")
							|| path.startsWith("/api/pro/requests") || path.startsWith("/api/comments")
							|| path.startsWith("/api/contributions"));
					if ((sensitive && !allowedReads.contains(route)) || sensitiveWrite) {
						checked++;
						if (!ImpersonationRules.isBlocked(m.name(), path)) {
							leaks.add(route + " (" + handler.getBeanType().getSimpleName() + ")");
						}
					}
				}
			}
		}
		assertThat(leaks).isEmpty();
		assertThat(checked).isGreaterThan(40);
		assertThat(ImpersonationRules.isBlocked("POST", "/api/me/boards")).isFalse();
		assertThat(ImpersonationRules.isBlocked("PUT", "/api/progress")).isFalse();
		assertThat(ImpersonationRules.isBlocked("POST", "/api/code/runs")).isFalse();
		assertThat(ImpersonationRules.isBlocked("POST", ImpersonationRules.STOP_PATH)).isFalse();
		assertThat(ImpersonationRules.isBlocked("GET", "/api/comments")).isFalse();
		assertThat(ImpersonationRules.isBlocked("GET", "/api/administrator")).isFalse();
		assertThat(ImpersonationRules.isBlocked("GET", "/api/banner")).isFalse();
	}

	// --- helpers

	private static String startPath(AppUser target) {
		return "/api/admin/people/" + target.id() + "/impersonate";
	}

	private ResultActions start(Cookie session, AppUser target) throws Exception {
		return start(session, target.id());
	}

	private ResultActions start(Cookie session, long targetId) throws Exception {
		return mvc.perform(post("/api/admin/people/" + targetId + "/impersonate").cookie(session).with(xsrf()));
	}

	/** A stored session of the owner, as a login leaves it. */
	private Cookie ownerSession() {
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

	/** The owner's session after starting to act as the member. */
	private Cookie actingCookie() throws Exception {
		return start(ownerSession(), member).andExpect(status().isOk()).andReturn().getResponse().getCookie("SESSION");
	}

	private List<String> stopReasons() {
		return jdbc.queryForList("""
				select detail->>'reason' from audit_log where action = 'impersonation.stop' and target = ?
				and actor_id = ? order by id
				""", String.class, "user:" + member.id(), owner.id());
	}

}
