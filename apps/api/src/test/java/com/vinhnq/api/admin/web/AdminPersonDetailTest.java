package com.vinhnq.api.admin.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** GET /api/admin/people/{id}/detail: the owner's read-only, audited activity summary of one account. */
class AdminPersonDetailTest extends IntegrationTestSupport {

	private static final String SECRET = "secret-board-note-" + UUID.randomUUID();

	private AppUser owner;

	private AppUser member;

	@BeforeEach
	void setUp() {
		owner = existingUser(SystemRole.OWNER);
		member = existingUser();
	}

	@Test
	void givenAnActiveMember_whenOwnerOpensDetail_thenFullSummaryAndAnAuditRow() throws Exception {
		long id = member.id();
		String today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).toString();
		long now = System.currentTimeMillis();
		jdbc.update("insert into signup_source (user_id, source) values (?, 'threads')", id);
		jdbc.update("insert into onboarding (user_id, answer_at, code_at) values (?, now(), now())", id);
		jdbc.update("insert into user_progress (user_id, data, version) values (?, ?::jsonb, 1)", id, """
				{"version":1,"nodes":{},"reading":{},
				 "cards":{"kb-a":{"box":1,"due":%d},"kb-b":{"box":2,"due":%d},"vocab-x":{"box":1,"due":0}},
				 "saved":{"post:p1":{"at":%d},"question:kb-q1":{"at":%d},"post:gone":{"at":%d,"off":true}},
				 "days":{"%s":{"cards":3,"topics":1,"code":0},"bad-key":{"cards":9}}}
				""".formatted(now - 1000, now + 86_400_000L, now - 50, now - 10, now, today));
		jdbc.update("insert into code_progress (user_id, exercise, runs, submits, solved_at) values (?, 'two-sum', 3, 1, now())", id);
		jdbc.update("insert into pro_trial_use (user_id, day, kind, item) values (?, ?::date, 'ANSWER', 'jvm/gc')", id, today);
		jdbc.update("insert into question_view (user_id, day, question, session_hash, hits) values (?, ?::date, 'jvm/gc', ?, 4)",
				id, today, "a".repeat(64));
		jdbc.update("insert into funnel_event (day, event, subject, user_id) values (?::date, 'pricing_view', ?, ?)",
				today, "u:" + id, id);
		Long board = jdbc.queryForObject(
				"insert into board (user_id, title, position) values (?, ?, 1) returning id", Long.class, id, SECRET);
		Long list = jdbc.queryForObject(
				"insert into board_list (board_id, title, position) values (?, ?, 1) returning id", Long.class, board, SECRET);
		jdbc.update("insert into card (board_id, list_id, title, description, position) values (?, ?, ?, ?, 1)", board,
				list, SECRET, SECRET);
		jdbc.update("insert into pro_request (user_id, status) values (?, 'PENDING')", id);
		AppUser referrer = existingUser();
		jdbc.update("insert into referral (referrer_id, referred_user_id) values (?, ?)", referrer.id(), id);
		int before = auditRows("people.detail.view", "user:" + id);

		String body = detail(owner, id, 200);

		assertThat((Integer) JsonPath.read(body, "$.account.id")).isEqualTo((int) id);
		assertThat((String) JsonPath.read(body, "$.account.role")).isEqualTo("MEMBER");
		assertThat((Boolean) JsonPath.read(body, "$.account.auth.google")).isTrue();
		assertThat((String) JsonPath.read(body, "$.account.signup.source")).isEqualTo("threads");
		assertThat((Object) JsonPath.read(body, "$.onboarding.answerAt")).isNotNull();
		assertThat((Object) JsonPath.read(body, "$.onboarding.simulationAt")).isNull();
		assertThat((Integer) JsonPath.read(body, "$.interview.learnedCards")).isEqualTo(2);
		assertThat((Integer) JsonPath.read(body, "$.interview.dueCards")).isEqualTo(1);
		assertThat((List<String>) JsonPath.read(body, "$.interview.recentViews[*].question")).containsExactly("jvm/gc");
		assertThat((Integer) JsonPath.read(body, "$.interview.recentViews[0].hits")).isEqualTo(4);
		assertThat((Integer) JsonPath.read(body, "$.code.exercises")).isEqualTo(1);
		assertThat((Integer) JsonPath.read(body, "$.code.solved")).isEqualTo(1);
		assertThat((List<Map<String, Object>>) JsonPath.read(body, "$.trial")).singleElement()
			.satisfies(row -> assertThat(row).containsEntry("kind", "ANSWER").containsEntry("today", 1).containsEntry("week", 1));
		assertThat((Integer) JsonPath.read(body, "$.saved.count")).isEqualTo(2);
		assertThat((List<String>) JsonPath.read(body, "$.saved.recent[*].slug")).containsExactly("q1", "p1");
		assertThat((List<String>) JsonPath.read(body, "$.saved.recent[*].type")).containsExactly("question", "post");
		assertThat((Integer) JsonPath.read(body, "$.boards.boards")).isEqualTo(1);
		assertThat((Integer) JsonPath.read(body, "$.boards.cards")).isEqualTo(1);
		assertThat((List<String>) JsonPath.read(body, "$.funnel[*].event")).contains("pricing_view");
		assertThat((List<String>) JsonPath.read(body, "$.payments.requests[*].status")).containsExactly("PENDING");
		assertThat((Integer) JsonPath.read(body, "$.payments.referral.invitedBy.id")).isEqualTo((int) referrer.id());
		List<Map<String, Object>> activity = JsonPath.read(body, "$.activity");
		assertThat(activity).hasSize(14);
		assertThat(activity.getLast()).containsEntry("day", today);
		// 4 (Store day log) + view + trial use + exercise + funnel events of today (sign-up writes some too)
		Integer funnelToday = jdbc.queryForObject("select count(*) from funnel_event where user_id = ? and day = ?::date",
				Integer.class, id, today);
		assertThat(activity.getLast()).containsEntry("count", 7 + funnelToday);

		assertThat(body).doesNotContain(SECRET).doesNotContain("a".repeat(64)).doesNotContain("password_hash");
		assertThat(auditRows("people.detail.view", "user:" + id)).isEqualTo(before + 1);
		Long actor = jdbc.queryForObject(
				"select actor_id from audit_log where action = 'people.detail.view' and target = ? order by id desc limit 1",
				Long.class, "user:" + id);
		assertThat(actor).isEqualTo(owner.id());
	}

	@Test
	void givenLongHistories_whenOwnerOpensDetail_thenEveryListIsCapped() throws Exception {
		long id = member.id();
		for (int index = 0; index < 15; index++) {
			jdbc.update("insert into question_view (user_id, day, question, session_hash) values (?, current_date - ?, ?, ?)",
					id, index, "jvm/q" + index, "b".repeat(64));
			jdbc.update("insert into funnel_event (day, event, detail, subject, user_id) values (current_date - ?, 'pricing_view', ?, ?, ?)",
					index, "d" + index, "u:" + id, id);
			jdbc.update("insert into code_progress (user_id, exercise) values (?, ?)", id, "ex-" + index);
			jdbc.update("insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, expires_at)"
					+ " select ?, ?, code, price_vnd, price_vnd, months, 'EXPIRED', now() from pro_plan limit 1",
					orderCode(), id);
		}
		StringBuilder saved = new StringBuilder();
		for (int index = 0; index < 12; index++) {
			saved.append(index == 0 ? "" : ",").append("\"post:s").append(index).append("\":{\"at\":").append(index).append('}');
		}
		jdbc.update("insert into user_progress (user_id, data, version) values (?, ?::jsonb, 1)", id,
				"{\"version\":1,\"nodes\":{},\"reading\":{},\"saved\":{" + saved + "}}");

		String body = detail(owner, id, 200);

		assertThat((List<?>) JsonPath.read(body, "$.interview.recentViews")).hasSize(10);
		assertThat((List<?>) JsonPath.read(body, "$.funnel")).hasSize(10);
		assertThat((List<?>) JsonPath.read(body, "$.code.recent")).hasSize(5);
		assertThat((Integer) JsonPath.read(body, "$.code.exercises")).isEqualTo(15);
		assertThat((List<?>) JsonPath.read(body, "$.payments.orders")).hasSize(10);
		assertThat((List<?>) JsonPath.read(body, "$.saved.recent")).hasSize(5);
		assertThat((Integer) JsonPath.read(body, "$.saved.count")).isEqualTo(12);
		assertThat((List<String>) JsonPath.read(body, "$.saved.recent[*].slug")).startsWith("s11");
	}

	/**
	 * Given a member with a past payment, a revoked admin grant and a live admin extension with a note, when the owner
	 * opens the detail, then every period is listed newest first with source, dates, who granted it, the note and
	 * whether it is live; the account's Pro names the ranked source.
	 */
	@Test
	void givenLiveAndPastEntitlements_whenOwnerOpensDetail_thenEveryPeriodWithSourceGranterAndNote() throws Exception {
		long id = member.id();
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'PAYMENT', "
				+ "now() - interval '60 days', now() - interval '30 days')", id);
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at, granted_by, note, revoked_at) values "
				+ "(?, 'MANUAL', now() - interval '20 days', now() + interval '10 days', ?, 'thử', now() - interval '19 days')",
				id, owner.id());
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at, granted_by, note) values "
				+ "(?, 'MANUAL', now() - interval '1 day', now() + interval '6 days', ?, 'gia hạn 7 ngày')", id, owner.id());

		String body = detail(owner, id, 200);

		List<Map<String, Object>> grants = JsonPath.read(body, "$.payments.entitlements");
		assertThat(grants).extracting(grant -> grant.get("source")).containsExactly("MANUAL", "MANUAL", "PAYMENT");
		assertThat(grants).extracting(grant -> grant.get("active")).containsExactly(true, false, false);
		assertThat(grants.getFirst()).containsEntry("note", "gia hạn 7 ngày").containsEntry("revokedAt", null);
		assertThat((Integer) JsonPath.read(body, "$.payments.entitlements[0].grantedBy.id")).isEqualTo((int) owner.id());
		assertThat(grants.get(1).get("revokedAt")).isNotNull();
		assertThat(grants.getLast()).containsEntry("grantedBy", null);
		assertThat(grants).allSatisfy(grant -> assertThat(grant.get("startsAt")).isNotNull());
		assertThat((String) JsonPath.read(body, "$.account.pro.primarySource")).isEqualTo("MANUAL");
		assertThat((Boolean) JsonPath.read(body, "$.account.pro.paid")).isFalse();
	}

	@Test
	void givenNotTheOwner_whenOpeningDetail_thenRefused() throws Exception {
		detail(existingUser(SystemRole.ADMIN), member.id(), 403);
		detail(existingUser(SystemRole.EDITOR), member.id(), 403);
		detail(existingUser(), member.id(), 403);
		mvc.perform(get("/api/admin/people/" + member.id() + "/detail")).andExpect(status().isUnauthorized());
		assertThat(auditRows("people.detail.view", "user:" + member.id())).isZero();
	}

	@Test
	void givenUnknownId_whenOwnerOpensDetail_then404AndNoAudit() throws Exception {
		long missing = Long.MAX_VALUE - 7;
		detail(owner, missing, 404);
		assertThat(auditRows("people.detail.view", "user:" + missing)).isZero();
	}

	@Test
	void givenANewMemberWithNoActivity_whenOwnerOpensDetail_thenEmptySectionsNotErrors() throws Exception {
		jdbc.update("delete from funnel_event where user_id = ?", member.id());
		String body = detail(owner, member.id(), 200);

		assertThat((Object) JsonPath.read(body, "$.onboarding")).isNull();
		assertThat((Integer) JsonPath.read(body, "$.interview.learnedCards")).isZero();
		assertThat((List<?>) JsonPath.read(body, "$.saved.recent")).isEmpty();
		assertThat((Object) JsonPath.read(body, "$.payments.referral.invitedBy")).isNull();
		assertThat((List<?>) JsonPath.read(body, "$.payments.entitlements")).isEmpty();
		assertThat((List<Map<String, Object>>) JsonPath.read(body, "$.activity")).hasSize(14)
			.allSatisfy(day -> assertThat(day).containsEntry("count", 0));
	}

	private String detail(AppUser actor, long id, int expected) throws Exception {
		return mvc.perform(get("/api/admin/people/" + id + "/detail").with(signedInAs(actor)))
			.andExpect(status().is(expected))
			.andReturn()
			.getResponse()
			.getContentAsString();
	}

	private static String orderCode() {
		String alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
		StringBuilder code = new StringBuilder("SR");
		for (int index = 0; index < 5; index++) {
			code.append(alphabet.charAt(java.util.concurrent.ThreadLocalRandom.current().nextInt(alphabet.length())));
		}
		return code.toString();
	}

}
