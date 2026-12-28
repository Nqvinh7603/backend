package com.vinhnq.api.admin.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * GET /api/admin/activity: one Vietnam day aggregated from progress, code runs, challenge, funnel, orders and sign-ins.
 * Each test works on its own far-future day, so other tests' rows never count.
 */
@SuppressWarnings("unchecked")
class AdminActivityTest extends IntegrationTestSupport {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	/** Three days apart: a test also reads the day before and after its own. A random day once hit another test's. */
	private static final AtomicInteger NEXT_DAY = new AtomicInteger();

	private AppUser owner;

	private LocalDate day;

	@BeforeEach
	void setUp() {
		owner = existingUser(SystemRole.OWNER);
		day = LocalDate.of(2040, 1, 1).plusDays(3L * NEXT_DAY.getAndIncrement());
	}

	@Test
	void givenMembersActiveInManyWays_whenDayRead_thenOneAggregatedRowEachAndTotals() throws Exception {
		// Given: a learner (progress, code, challenge, checkout, order), a member who only signed in, and staff.
		AppUser learner = existingUser();
		AppUser visitor = existingUser();
		AppUser admin = existingUser(SystemRole.ADMIN);
		progress(learner, at(10, 0), "{\"cards\":3,\"topics\":2,\"code\":0,\"interviews\":1}");
		codeRun(learner, "RUN", at(10, 5));
		codeRun(learner, "RUN", at(10, 6));
		codeRun(learner, "SUBMIT", at(21, 30));
		jdbc.update("""
				insert into daily_challenge_done (user_id, day, kind, correct, first_correct, attempts, at, correct_at)
				values (?, ?, 'quiz', true, true, 1, ?, ?)""", learner.id(), day, ts(at(8, 0)), ts(at(8, 0)));
		funnel(learner, "checkout_opened", at(11, 0));
		order(learner, at(11, 1), null);
		jdbc.update("update app_user set last_login_at = ? where id = ?", ts(at(9, 0)), visitor.id());
		progress(admin, at(12, 0), "{\"cards\":50,\"topics\":0,\"code\":0}");
		funnel(null, "checkout_opened", at(13, 0)); // a guest

		// When
		String body = read("day=" + day);

		// Then
		assertThat(ids(body)).containsExactly(learner.id(), visitor.id());
		Map<String, Object> row = row(body, learner.id());
		assertThat(row).containsEntry("questions", 3).containsEntry("posts", 2).containsEntry("mocks", 1)
			.containsEntry("codeRuns", 2).containsEntry("codeSubmits", 1).containsEntry("challenges", 1)
			.containsEntry("checkouts", 1).containsEntry("orders", 1).containsEntry("paid", 0)
			.containsEntry("score", 12).containsEntry("pro", false).containsEntry("email", learner.email());
		assertThat(Instant.parse((String) row.get("firstAt"))).isEqualTo(at(8, 0));
		assertThat(Instant.parse((String) row.get("lastAt"))).isEqualTo(at(21, 30));
		assertThat(row(body, visitor.id())).containsEntry("score", 0).containsEntry("questions", 0);
		Map<String, Object> kpis = JsonPath.read(body, "$.kpis");
		assertThat(kpis).containsEntry("activeMembers", 2).containsEntry("questions", 3).containsEntry("posts", 2)
			.containsEntry("codeRuns", 2).containsEntry("codeSubmits", 1).containsEntry("mocks", 1)
			.containsEntry("challenges", 1).containsEntry("checkouts", 2).containsEntry("ordersCreated", 1)
			.containsEntry("ordersPaid", 0);
		assertThat((String) JsonPath.read(body, "$.day")).isEqualTo(day.toString());
	}

	@Test
	void givenActivityAroundVietnamMidnight_whenDayRead_thenOnlyTheVietnamDayCounts() throws Exception {
		// Given: 23:59:59 the evening before (16:59:59Z) and 00:00 the next day are outside; 00:00 and 23:59 inside.
		AppUser member = existingUser();
		Instant start = day.atStartOfDay(VN).toInstant();
		Instant end = day.plusDays(1).atStartOfDay(VN).toInstant();
		codeRun(member, "RUN", start.minusSeconds(1));
		codeRun(member, "RUN", start);
		codeRun(member, "RUN", end.minusSeconds(60));
		codeRun(member, "RUN", end);

		// When
		String body = read("day=" + day);

		// Then
		assertThat(row(body, member.id())).containsEntry("codeRuns", 2);
		assertThat(Instant.parse((String) row(body, member.id()).get("firstAt"))).isEqualTo(start);
		assertThat(Instant.parse((String) JsonPath.read(body, "$.from"))).isEqualTo(start);
		assertThat(start.toString()).isEqualTo(day.minusDays(1) + "T17:00:00Z");
		assertThat(row(read("day=" + day.minusDays(1)), member.id())).containsEntry("codeRuns", 1);
		assertThat(row(read("day=" + day.plusDays(1)), member.id())).containsEntry("codeRuns", 1);
	}

	@Test
	void givenMoreMembersThanAPage_whenPaging_thenMostActiveFirstAndEveryRowOnce() throws Exception {
		// Given: scores 4, 3, 3, 1, 1.
		List<AppUser> members = new ArrayList<>();
		for (int runs : new int[] { 4, 3, 3, 1, 1 }) {
			AppUser member = existingUser();
			for (int i = 0; i < runs; i++) {
				codeRun(member, "RUN", at(10, i));
			}
			members.add(member);
		}

		// When
		String first = read("day=" + day + "&size=2");
		String second = read("day=" + day + "&size=2&page=1");
		String third = read("day=" + day + "&size=2&page=2");

		// Then
		List<Long> all = new ArrayList<>(ids(first));
		all.addAll(ids(second));
		all.addAll(ids(third));
		assertThat(all).containsExactlyInAnyOrderElementsOf(members.stream().map(AppUser::id).toList()).hasSize(5);
		assertThat(all.getFirst()).isEqualTo(members.getFirst().id());
		List<Integer> scores = new ArrayList<>((List<Integer>) JsonPath.read(first, "$.items[*].score"));
		scores.addAll(JsonPath.read(second, "$.items[*].score"));
		scores.addAll(JsonPath.read(third, "$.items[*].score"));
		assertThat(scores).containsExactly(4, 3, 3, 1, 1);
		assertThat((List<Integer>) JsonPath.read(third, "$.items[*].score")).hasSize(1);
		for (String page : List.of(first, second, third)) {
			assertThat((Integer) JsonPath.read(page, "$.total")).isEqualTo(5);
			assertThat((Integer) JsonPath.read(page, "$.kpis.activeMembers")).isEqualTo(5);
			assertThat((Integer) JsonPath.read(page, "$.size")).isEqualTo(2);
		}
		assertThat((Integer) JsonPath.read(third, "$.page")).isEqualTo(2);
	}

	@Test
	void givenMemberOrBadParams_whenRead_then403Or400() throws Exception {
		mvc.perform(get("/api/admin/activity").with(signedInAs(existingUser()))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/activity?day=06-12-2026").with(signedInAs(owner))).andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/activity?page=-1").with(signedInAs(owner))).andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/activity?size=1001").with(signedInAs(owner))).andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/activity").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private String read(String query) throws Exception {
		return mvc.perform(get("/api/admin/activity?" + query).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
	}

	private Instant at(int hour, int minute) {
		return day.atTime(hour, minute).atZone(VN).toInstant();
	}

	private static Timestamp ts(Instant at) {
		return Timestamp.from(at);
	}

	private void progress(AppUser who, Instant savedAt, String dayLog) {
		jdbc.update("""
				insert into user_progress (user_id, data, version, updated_at)
				values (?, cast(? as jsonb), 1, ?)""", who.id(),
				"{\"version\":1,\"nodes\":{},\"reading\":{},\"days\":{\"" + day + "\":" + dayLog + "}}", ts(savedAt));
	}

	private void codeRun(AppUser who, String mode, Instant at) {
		jdbc.update("""
				insert into code_job (id, user_id, exercise, mode, status, source, inputs, time_ms, memory_mb,
				    output_bytes, created_at)
				values (?, ?, 'activity-test', ?, 'DONE', 'class A {}', '{}', 1000, 64, 1024, ?)""", UUID.randomUUID(),
				who.id(), mode, ts(at));
	}

	private void funnel(AppUser who, String event, Instant at) {
		jdbc.update("insert into funnel_event (day, event, subject, user_id, created_at) values (?, ?, ?, ?, ?)", day,
				event, who == null ? "a:" + UUID.randomUUID() : "u:" + who.id(), who == null ? null : who.id(), ts(at));
	}

	private void order(AppUser who, Instant createdAt, Instant confirmedAt) {
		String alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
		StringBuilder code = new StringBuilder("SR");
		for (int i = 0; i < 5; i++) {
			code.append(alphabet.charAt(ThreadLocalRandom.current().nextInt(alphabet.length())));
		}
		jdbc.update("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, created_at,
				    expires_at, confirmed_at)
				values (?, ?, 'PRO_3M', 79000, 79000, 3, ?, ?, ?, ?)""", code.toString(), who.id(),
				confirmedAt == null ? "EXPIRED" : "CONFIRMED", ts(createdAt), ts(createdAt.plusSeconds(86_400)),
				confirmedAt == null ? null : ts(confirmedAt));
	}

	private static List<Long> ids(String body) {
		List<Number> ids = JsonPath.read(body, "$.items[*].id");
		return ids.stream().map(Number::longValue).toList();
	}

	private static Map<String, Object> row(String body, long id) {
		List<Map<String, Object>> rows = JsonPath.read(body, "$.items[?(@.id == " + id + ")]");
		assertThat(rows).hasSize(1);
		return rows.getFirst();
	}

}
