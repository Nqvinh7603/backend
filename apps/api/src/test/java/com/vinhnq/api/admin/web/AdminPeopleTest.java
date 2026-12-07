package com.vinhnq.api.admin.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.ConsentSource;
import com.vinhnq.api.user.domain.UserStatus;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * GET /api/admin/people: users joined with role, live Pro, newsletter opt-in and signup source. Every test tags its
 * own users (name contains a random tag) and searches for the tag, so rows of other tests never count.
 */
class AdminPeopleTest extends IntegrationTestSupport {

	private AppUser owner;

	private String tag;

	@BeforeEach
	void setUp() {
		owner = existingUser(SystemRole.OWNER);
		tag = "ppl" + UUID.randomUUID().toString().substring(0, 8);
	}

	@Test
	void givenUsersWithProNewsletterAndSource_whenListing_thenOneJoinedRowPerUser() throws Exception {
		AppUser paid = tagged("paid");
		AppUser plain = tagged("plain");
		AppUser editor = tagged("editor");
		AppUser revoked = tagged("revoked");
		AppUser expired = tagged("expired");
		setRole(editor.id(), SystemRole.EDITOR);
		pro(paid.id(), "PAYMENT", "now() - interval '1 day'", "now() + interval '20 days'", false);
		users.setMarketingConsent(paid, true, ConsentSource.SIGNUP);
		users.setMarketingConsent(revoked, false, null);
		jdbc.update("insert into signup_source (user_id, source) values (?, 'threads')", paid.id());
		pro(editor.id(), "MANUAL", "now()", null, false);
		jdbc.update("insert into pro_request (user_id, status, decided_at) values (?, 'APPROVED', now())", editor.id());
		pro(revoked.id(), "MANUAL", "now() - interval '1 day'", null, true);
		pro(expired.id(), "PAYMENT", "now() - interval '40 days'", "now() - interval '10 days'", false);

		String body = list("query=" + tag);

		assertThat(ids(body)).containsExactly(expired.id(), revoked.id(), editor.id(), plain.id(), paid.id());
		assertThat((Integer) JsonPath.read(body, "$.total")).isEqualTo(5);
		assertThat((Map<String, Integer>) JsonPath.read(body, "$.counts"))
			.containsExactlyInAnyOrderEntriesOf(
					Map.of("all", 5, "pro", 2, "consented", 1, "newsletter", 1, "admins", 1));
		Map<String, Object> paidRow = row(body, paid.id());
		assertThat(paidRow).containsEntry("newsletter", true).containsEntry("signupSource", "threads").containsEntry("role", "MEMBER");
		assertThat(paidRow).containsEntry("marketingConsentSource", "signup_reminder").containsEntry("marketingOptOutAt", null);
		assertThat(paidRow.get("marketingConsentAt")).isNotNull();
		assertThat(row(body, plain.id())).containsEntry("marketingConsentAt", null).containsEntry("marketingOptOutAt", null);
		assertThat(row(body, revoked.id())).containsEntry("marketingConsentAt", null);
		assertThat(row(body, revoked.id()).get("marketingOptOutAt")).isNotNull();
		assertThat((Map<String, Object>) paidRow.get("pro")).containsEntry("source", "PAYMENT").containsKey("expiresAt");
		assertThat(((Map<String, Object>) paidRow.get("pro")).get("expiresAt")).isNotNull();
		Map<String, Object> editorRow = row(body, editor.id());
		assertThat(editorRow).containsEntry("role", "EDITOR").containsEntry("newsletter", false);
		assertThat((Map<String, Object>) editorRow.get("pro")).containsEntry("source", "REQUEST").containsEntry("expiresAt", null);
		assertThat(row(body, plain.id())).containsEntry("pro", null).containsEntry("signupSource", null);
		assertThat(row(body, revoked.id())).containsEntry("pro", null);
		assertThat(row(body, expired.id())).containsEntry("pro", null);
	}

	@Test
	void givenStackedPaidPeriods_whenListing_thenProEndsAtTheLastPeriod() throws Exception {
		AppUser user = tagged("stacked");
		pro(user.id(), "PAYMENT", "now() - interval '5 days'", "now() + interval '25 days'", false);
		pro(user.id(), "PAYMENT", "now() + interval '25 days'", "now() + interval '55 days'", false);
		AppUser future = tagged("future");
		pro(future.id(), "PAYMENT", "now() + interval '3 days'", "now() + interval '33 days'", false);

		String body = list("query=" + tag + "&filter=pro");

		assertThat(ids(body)).containsExactly(user.id());
		String expires = JsonPath.read(body, "$.items[0].pro.expiresAt");
		Long days = jdbc.queryForObject("select round(extract(epoch from (?::timestamptz - now())) / 86400)::bigint",
				Long.class, expires);
		assertThat(days).isEqualTo(55L);
	}

	@Test
	void givenEachFilter_whenListing_thenOnlyMatchingRowsAndTotalOfThatTab() throws Exception {
		AppUser pro = tagged("pro");
		AppUser reader = tagged("reader");
		AppUser admin = tagged("admin");
		pro(pro.id(), "MANUAL", "now()", null, false);
		users.setMarketingConsent(reader, true, ConsentSource.PROMPT);
		setRole(admin.id(), SystemRole.ADMIN);

		assertThat(ids(list("query=" + tag + "&filter=pro"))).containsExactly(pro.id());
		assertThat(ids(list("query=" + tag + "&filter=consented"))).containsExactly(reader.id());
		assertThat(ids(list("query=" + tag + "&filter=NEWSLETTER"))).containsExactly(reader.id()); // old links
		assertThat((Integer) JsonPath.read(list("query=" + tag + "&filter=newsletter"), "$.total")).isEqualTo(1);
		assertThat(ids(list("query=" + tag + "&filter=admins"))).containsExactly(admin.id());
		assertThat(ids(list("query=" + tag + "&filter=nope"))).containsExactly(admin.id(), reader.id(), pro.id());
		assertThat((Integer) JsonPath.read(list("query=" + tag + "&filter=admins"), "$.total")).isEqualTo(1);
		setStatus(reader.id(), UserStatus.DISABLED);
		String disabled = list("query=" + tag + "&status=DISABLED");
		assertThat(ids(disabled)).containsExactly(reader.id());
		assertThat((Map<String, Integer>) JsonPath.read(disabled, "$.counts"))
			.containsExactlyInAnyOrderEntriesOf(Map.of("all", 1, "pro", 0, "consented", 1, "newsletter", 1, "admins", 0));
		assertThat(ids(list("query=" + tag + "&role=admin"))).containsExactly(admin.id());
	}

	@Test
	void givenPlanAndConsentFilters_whenListing_thenOnlyMatchingRowsAndTotal() throws Exception {
		AppUser timed = tagged("timed");
		AppUser lifetime = tagged("lifetime");
		AppUser free = tagged("free");
		AppUser optedOut = tagged("optout");
		pro(timed.id(), "PAYMENT", "now() - interval '1 day'", "now() + interval '30 days'", false);
		pro(lifetime.id(), "PAYMENT", "now() - interval '1 day'", null, false);
		users.setMarketingConsent(timed, true, ConsentSource.SIGNUP);
		users.setMarketingConsent(optedOut, false, null);

		assertThat(ids(list("query=" + tag + "&plan=pro"))).containsExactly(lifetime.id(), timed.id());
		assertThat(ids(list("query=" + tag + "&plan=LIFETIME"))).containsExactly(lifetime.id());
		String freeBody = list("query=" + tag + "&plan=free");
		assertThat(ids(freeBody)).containsExactly(optedOut.id(), free.id());
		assertThat((Integer) JsonPath.read(freeBody, "$.total")).isEqualTo(2);
		assertThat(ids(list("query=" + tag + "&consent=yes"))).containsExactly(timed.id());
		assertThat(ids(list("query=" + tag + "&consent=no"))).containsExactly(optedOut.id(), free.id(), lifetime.id());
		assertThat(ids(list("query=" + tag + "&consent=no&plan=pro"))).containsExactly(lifetime.id());
		mvc.perform(get("/api/admin/people?plan=gold").with(signedInAs(owner))).andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/people?consent=maybe").with(signedInAs(owner))).andExpect(status().isBadRequest());
	}

	@Test
	void givenProfileStats_whenListing_thenLearnedQuestionsPerRow() throws Exception {
		AppUser learner = tagged("learner");
		AppUser fresh = tagged("fresh");
		jdbc.update("""
				insert into profile_stats (user_id, progress_version, streak, longest_streak, active_days_week,
				    questions_learned, questions_week, vocab_learned)
				values (?, 1, 0, 0, 0, 13, 0, 0)""", learner.id());

		String body = list("query=" + tag);

		assertThat(row(body, learner.id())).containsEntry("learned", 13);
		assertThat(row(body, fresh.id())).containsEntry("learned", 0);
	}

	@Test
	void givenSearchByEmailOrName_whenListing_thenCaseInsensitiveAndWildcardsAreLiteral() throws Exception {
		AppUser byName = tagged("Alpha");
		AppUser byEmail = existingUser();
		jdbc.update("update app_user set email = ? where id = ?", tag.toUpperCase() + "-mail@example.com", byEmail.id());

		assertThat(ids(list("query=" + tag.toUpperCase()))).containsExactly(byEmail.id(), byName.id());
		assertThat(ids(list("query=alpha%25" + tag))).isEmpty();
	}

	@Test
	void givenMoreRowsThanSize_whenFollowingNext_thenEveryRowOnceAndOffsetMatches() throws Exception {
		List<Long> created = new ArrayList<>();
		for (int index = 0; index < 5; index++) {
			created.add(tagged("u" + index).id());
		}
		String first = list("query=" + tag + "&size=2");
		String next = JsonPath.read(first, "$.next");
		assertThat(next).isNotNull();
		String second = list("query=" + tag + "&size=2&cursor=" + next);
		String third = list("query=" + tag + "&size=2&cursor=" + JsonPath.read(second, "$.next"));
		assertThat((Object) JsonPath.read(third, "$.next")).isNull();

		List<Long> all = new ArrayList<>(ids(first));
		all.addAll(ids(second));
		all.addAll(ids(third));
		assertThat(all).containsExactlyElementsOf(created.reversed());
		assertThat(ids(list("query=" + tag + "&size=2&offset=2"))).isEqualTo(ids(second));
		assertThat((Integer) JsonPath.read(second, "$.total")).isEqualTo(5);
	}

	@Test
	void givenMemberGuestOrBadParameters_whenListing_thenRefused() throws Exception {
		mvc.perform(get("/api/admin/people").with(signedInAs(existingUser()))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/people").with(signedInAs(existingUser(SystemRole.EDITOR))))
			.andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/people")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/admin/people?size=1001").with(signedInAs(owner))).andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/people?cursor=abc").with(signedInAs(owner))).andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/people?status=GONE").with(signedInAs(owner))).andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/people?size=1000").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.counts.all").isNumber());
	}

	private AppUser tagged(String name) {
		AppUser user = existingUser();
		jdbc.update("update app_user set name = ? where id = ?", name + " " + tag, user.id());
		return user;
	}

	private void pro(long userId, String source, String startsAt, String expiresAt, boolean revoked) {
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at, revoked_at) values (?, ?, "
				+ startsAt + ", " + (expiresAt == null ? "null" : expiresAt) + ", " + (revoked ? "now()" : "null") + ")",
				userId, source);
	}

	private String list(String query) throws Exception {
		return mvc.perform(get("/api/admin/people?" + query).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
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
