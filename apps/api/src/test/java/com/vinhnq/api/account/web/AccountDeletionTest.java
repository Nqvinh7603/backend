package com.vinhnq.api.account.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.shared.security.SessionAuthentication;
import com.vinhnq.api.shared.security.SessionSignIn;
import com.vinhnq.api.user.domain.AppUser;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Self-service deletion, DELETE /api/me/account. Given a signed-in member, When they type XOA / DELETE and
 * re-authenticate (their password, or a Google sign-in within 10 minutes), Then every row tied to the account is gone
 * or anonymised (orders kept for accounting without the buyer, audit rows without PII), every session ends, the
 * cookies are cleared and a confirmation mail goes out. Owner / admin accounts are refused until demoted.
 */
class AccountDeletionTest extends IntegrationTestSupport {

	static final String PASSWORD = "correct horse battery";

	static final String VERIFY_LINK = "http://localhost:3000/api/auth/verify?token=";

	private final String ip = "test-" + UUID.randomUUID();

	@Autowired
	JdbcIndexedSessionRepository sessionRepository;

	private static String body(String confirm, String password) {
		return password == null ? "{\"confirm\":\"" + confirm + "\"}"
				: "{\"confirm\":\"" + confirm + "\",\"password\":\"" + password + "\"}";
	}

	/** Registers a password account, verifies it, signs in for real and returns its SESSION cookie. */
	private Cookie passwordAccount(String email) throws Exception {
		mvc.perform(post("/api/auth/register").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\",\"name\":\"Le Van C\"}"))
			.andExpect(status().isAccepted());
		String token = tokenIn(lastMailTo(email), VERIFY_LINK);
		mvc.perform(get("/api/auth/verify").param("token", token)).andExpect(status().isFound());
		return signIn(email);
	}

	private Cookie signIn(String email) throws Exception {
		return mvc
			.perform(post("/api/auth/login").with(xsrf())
				.header("CF-Connecting-IP", ip)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\"}"))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getCookie("SESSION");
	}

	private ResultActions deleteWith(Cookie session, String json) throws Exception {
		return mvc.perform(delete("/api/me/account").cookie(session)
			.with(xsrf())
			.header("CF-Connecting-IP", ip)
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	/** A real stored session of a Google-only member that signed in {@code ago} ago, as its SESSION cookie. */
	private Cookie googleSession(AppUser user, Duration ago) {
		return storedSession(sessionRepository, user, System.currentTimeMillis() - ago.toMillis());
	}

	private static <S extends Session> Cookie storedSession(SessionRepository<S> repository, AppUser user,
			long signedInAt) {
		S session = repository.createSession();
		SecurityContext context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(SessionAuthentication.of(user.id(), "MEMBER"));
		session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, context);
		session.setAttribute(SessionSignIn.SIGNED_IN_AT, signedInAt);
		repository.save(session);
		return new Cookie("SESSION", Base64.getEncoder().encodeToString(session.getId().getBytes(StandardCharsets.UTF_8)));
	}

	private ResultActions deleteAsGoogle(AppUser user, Duration ago, String json) throws Exception {
		return mvc.perform(delete("/api/me/account").cookie(googleSession(user, ago))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private long userIdOf(String email) {
		return users.findByEmail(email).orElseThrow().id();
	}

	private boolean exists(long userId) {
		return jdbc.queryForObject("select count(*) from app_user where id = ?", Integer.class, userId) == 1;
	}

	private static String orderCode() {
		String alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
		StringBuilder code = new StringBuilder("SR");
		for (int i = 0; i < 5; i++) {
			code.append(alphabet.charAt(ThreadLocalRandom.current().nextInt(alphabet.length())));
		}
		return code.toString();
	}

	private void order(long userId, String code, String status) {
		jdbc.update("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, expires_at,
				                           confirmed_at)
				values (?, ?, 'PRO_3M', 79000, 79000, 3, ?, now() + interval '1 day',
				        case when ? = 'CONFIRMED' then now() end)
				""", code, userId, status, status);
	}

	/** Every foreign key to app_user as (table, column), read from the catalog: new tables are covered too. */
	private List<Map<String, Object>> foreignKeys() {
		return jdbc.queryForList("""
				select t.relname as tab, a.attname as col, c.confdeltype as action
				from pg_constraint c
				join pg_class t on t.oid = c.conrelid
				join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
				where c.contype = 'f' and c.confrelid = 'app_user'::regclass
				order by 1, 2
				""");
	}

	@Test
	void givenEveryForeignKeyToAppUser_thenItCascadesOrSetsNull_soADeletionIsNeverBlocked() {
		List<Map<String, Object>> keys = foreignKeys();
		assertThat(keys).hasSizeGreaterThan(40);
		assertThat(keys).allSatisfy(fk -> assertThat(String.valueOf(fk.get("action")))
			.as(fk.get("tab") + "." + fk.get("col"))
			.isIn("c", "n"));
		assertThat(keys).filteredOn(fk -> fk.get("tab").equals("payment_order") && fk.get("col").equals("user_id"))
			.singleElement()
			.satisfies(fk -> assertThat(String.valueOf(fk.get("action"))).as("orders are kept").isEqualTo("n"));
		assertThat(keys)
			.filteredOn(fk -> fk.get("tab").equals("referral") && fk.get("col").equals("referred_user_id"))
			.singleElement()
			.satisfies(fk -> assertThat(String.valueOf(fk.get("action"))).as("referrer caps kept").isEqualTo("n"));
	}

	@Test
	void givenPasswordMemberWithDataEverywhere_whenDeletingWithPassword_thenEverythingGoneOrAnonymised_sessionsEnd_mailSent()
			throws Exception {
		String email = uniqueEmail();
		Cookie session = passwordAccount(email);
		Cookie otherSession = signIn(email);
		long id = userIdOf(email);
		AppUser other = existingUser();
		AppUser invitedFriend = existingUser();
		mvc.perform(get("/api/me").cookie(session)).andExpect(status().isOk());

		// Study data, Pro, referrals both ways, comments with someone else's reply, staff-like rows, mail and logins.
		jdbc.update("insert into user_progress (user_id, data, version) values (?, '{\"cards\":{}}'::jsonb, 1)"
				+ " on conflict (user_id) do nothing", id);
		String paid = orderCode();
		String open = orderCode();
		order(id, paid, "CONFIRMED");
		order(id, open, "PENDING");
		jdbc.update("insert into entitlement (user_id, source, expires_at) values (?, 'MANUAL', now() + interval '30 days')",
				id);
		jdbc.update("insert into referral (referrer_id, referred_user_id, status, referrer_days, referred_days, rewarded_at)"
				+ " values (?, ?, 'REWARDED', 7, 7, now())", other.id(), id);
		jdbc.update("insert into referral (referrer_id, referred_user_id, status) values (?, ?, 'PENDING')", id,
				invitedFriend.id());
		jdbc.update("insert into referral_code (user_id, code) values (?, ?)", id,
				UUID.randomUUID().toString().substring(0, 8));
		String post = "deletion-" + UUID.randomUUID().toString().substring(0, 8);
		Long mine = jdbc.queryForObject("insert into comment (target_type, target_key, author_id, body)"
				+ " values ('POST', ?, ?, 'mine') returning id", Long.class, post, id);
		jdbc.update("insert into comment (target_type, target_key, parent_id, author_id, body) values ('POST', ?, ?, ?, 'reply')",
				post, mine, other.id());
		jdbc.update("insert into comment (target_type, target_key, author_id, body) values ('POST', ?, ?, 'theirs')", post,
				other.id());
		jdbc.update("insert into comment_count (target_type, target_key, visible) values ('POST', ?, 3)", post);
		jdbc.update("insert into question_view (user_id, day, question, session_hash) values (?, current_date, 'java/q1', repeat('a', 64))",
				id);
		jdbc.update("insert into pro_trial_use (user_id, day, kind, item) values (?, current_date, 'ANSWER', 'java/q2')",
				id);
		jdbc.update("insert into audit_log (actor_id, action, target, detail) values (?, 'test.action', 'user:1', ?::jsonb)",
				id, "{\"email\":\"" + email + "\"}");
		jdbc.update("insert into audit_log (actor_id, action, target, detail) values (?, 'pro.grant', ?, '{\"days\":7}'::jsonb)",
				other.id(), "user:" + id);
		jdbc.update("insert into invite (id, email, role_id, token_hash, invited_by, expires_at)"
				+ " values (?, ?, (select id from role where key = 'MEMBER'), ?, ?, now() + interval '1 day')", UUID.randomUUID(), email,
				UUID.randomUUID().toString().replace("-", "").repeat(2), other.id());
		UUID sentByMember = UUID.randomUUID();
		jdbc.update("insert into invite (id, email, role_id, token_hash, invited_by, expires_at)"
				+ " values (?, ?, (select id from role where key = 'MEMBER'), ?, ?, now() + interval '1 day')", sentByMember, uniqueEmail(),
				UUID.randomUUID().toString().replace("-", "").repeat(2), id);
		jdbc.update("insert into login_attempt (email, ip, success) values (?, '1.2.3.4', false)", email);

		MockHttpServletResponse response = deleteWith(session, body("XOA", PASSWORD)).andExpect(status().isNoContent())
			.andReturn()
			.getResponse();

		// Cookies cleared, every session over (this one and the other browser).
		assertThat(response.getHeaders("Set-Cookie")).anySatisfy(c -> assertThat(c).startsWith("SESSION=;").contains("Max-Age=0"))
			.anySatisfy(c -> assertThat(c).startsWith("XSRF-TOKEN=;").contains("Max-Age=0"));
		mvc.perform(get("/api/me").cookie(session)).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/me").cookie(otherSession)).andExpect(status().isUnauthorized());
		assertThat(jdbc.queryForObject("select count(*) from spring_session where principal_name = ?", Integer.class,
				SessionAuthentication.principalName(id))).isZero();

		// No row anywhere still points at the account.
		assertThat(exists(id)).isFalse();
		for (Map<String, Object> fk : foreignKeys()) {
			Integer left = jdbc.queryForObject(
					"select count(*) from " + fk.get("tab") + " where " + fk.get("col") + " = ?", Integer.class, id);
			assertThat(left).as(fk.get("tab") + "." + fk.get("col")).isZero();
		}

		// Orders kept for accounting, without the buyer; the open one cancelled.
		assertThat(jdbc.queryForMap("select user_id, amount_vnd, status, created_at from payment_order where code = ?", paid))
			.containsEntry("user_id", null)
			.containsEntry("amount_vnd", 79000)
			.containsEntry("status", "CONFIRMED")
			.extractingByKey("created_at")
			.isNotNull();
		assertThat(jdbc.queryForMap("select user_id, status, cancel_reason from payment_order where code = ?", open))
			.containsEntry("user_id", null)
			.containsEntry("status", "CANCELLED")
			.containsEntry("cancel_reason", "account_deleted");
		mvc.perform(get("/api/admin/pro/orders").param("q", paid).with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items[0].code").value(paid))
			.andExpect(jsonPath("$.items[0].amountVnd").value(79000))
			.andExpect(jsonPath("$.items[0].user.name").value("Deleted account"));

		// The referrer keeps the reward on record (caps cannot be reset by deleting friends).
		assertThat(jdbc.queryForObject("select count(*) from referral where referrer_id = ? and referred_user_id is null"
				+ " and status = 'REWARDED'", Integer.class, other.id())).isEqualTo(1);
		mvc.perform(get("/api/me/referral").with(signedInAs(other))).andExpect(jsonPath("$.daysEarned").value(7));

		// Comments: the member's and the reply under it gone, the count follows; others' comments stay.
		assertThat(jdbc.queryForObject("select visible from comment_count where target_type = 'POST' and target_key = ?",
				Integer.class, post)).isEqualTo(1);

		// Audit: actions kept, no email left, the deletion itself recorded without PII.
		assertThat(jdbc.queryForObject("select count(*) from audit_log where position(lower(?) in lower(detail::text)) > 0",
				Integer.class, email)).isZero();
		assertThat(jdbc.queryForObject("select count(*) from audit_log where action = 'test.action' and actor_id is null"
				+ " and detail->>'redacted' = 'account_deleted'", Integer.class)).isGreaterThanOrEqualTo(1);
		assertThat(auditRows("pro.grant", "user:" + id)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from audit_log where action = 'account.delete' and target = ?"
				+ " and actor_id is null", Integer.class, "user:" + id)).isEqualTo(1);

		// Email-keyed rows: invites to the address and failed logins gone; an invite the member sent stays.
		assertThat(jdbc.queryForObject("select count(*) from invite where email = ?", Integer.class, email)).isZero();
		assertThat(jdbc.queryForObject("select count(*) from login_attempt where email = ?", Integer.class, email)).isZero();
		assertThat(jdbc.queryForObject("select invited_by from invite where id = ?", Long.class, sentByMember)).isNull();

		// Only the confirmation mail still carries the address; it goes out.
		assertThat(jdbc.queryForList("select kind from mail_outbox where lower(recipient) = lower(?)", String.class, email))
			.containsExactly("account_deleted");
		var mail = lastMailTo(email);
		assertThat(mail.subject()).contains("đã được xoá");
		assertThat(mail.text()).contains("Pro");
	}

	@Test
	void givenPasswordMember_whenPasswordMissingOrWrong_thenRefused_andNothingDeleted() throws Exception {
		String email = uniqueEmail();
		Cookie session = passwordAccount(email);

		deleteWith(session, body("XOA", null)).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("wrong_password"));
		deleteWith(session, body("XOA", "not my password")).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("wrong_password"));

		assertThat(exists(userIdOf(email))).isTrue();
		mvc.perform(get("/api/me").cookie(session)).andExpect(status().isOk());
	}

	@Test
	void givenMember_whenConfirmationTextIsWrong_then400_andNothingDeleted() throws Exception {
		String email = uniqueEmail();
		Cookie session = passwordAccount(email);

		deleteWith(session, body("xin xoa", PASSWORD)).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("confirmation_mismatch"));
		deleteWith(session, "{}").andExpect(status().isBadRequest());

		assertThat(exists(userIdOf(email))).isTrue();
	}

	@Test
	void givenGoogleOnlyMember_whenSignedInLongerThanTenMinutesAgo_thenReauthRequired_andAFreshSignInDeletes()
			throws Exception {
		AppUser member = existingUser();

		deleteAsGoogle(member, Duration.ofMinutes(20), body("DELETE", null)).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("reauth_required"));
		mvc.perform(delete("/api/me/account").with(signedInAs(member))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body("DELETE", null)))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("reauth_required"));
		assertThat(exists(member.id())).isTrue();

		deleteAsGoogle(member, Duration.ofMinutes(2), body("Xóa", null)).andExpect(status().isNoContent());
		assertThat(exists(member.id())).isFalse();
		assertThat(lastMailTo(member.email()).subject()).contains("đã được xoá");
	}

	@Test
	void givenOwnerOrAdmin_whenDeleting_then409_untilDemoted() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser admin = existingUser(SystemRole.ADMIN);

		deleteAsGoogle(owner, Duration.ZERO, body("XOA", null)).andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("staff_account"));
		deleteAsGoogle(admin, Duration.ZERO, body("XOA", null)).andExpect(status().isConflict());
		assertThat(exists(owner.id())).isTrue();
		assertThat(exists(admin.id())).isTrue();

		setRole(admin.id(), SystemRole.MEMBER);
		deleteAsGoogle(admin, Duration.ZERO, body("XOA", null)).andExpect(status().isNoContent());
		assertThat(exists(admin.id())).isFalse();
	}

	@Test
	void givenNoCsrfTokenOrNoSession_thenRefused() throws Exception {
		AppUser member = existingUser();

		mvc.perform(delete("/api/me/account").cookie(googleSession(member, Duration.ZERO))
			.contentType(MediaType.APPLICATION_JSON)
			.content(body("XOA", null))).andExpect(status().isForbidden());
		mvc.perform(delete("/api/me/account").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body("XOA", null))).andExpect(status().isUnauthorized());
		assertThat(exists(member.id())).isTrue();
	}

}
