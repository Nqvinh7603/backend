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
import java.time.Instant;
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
	void givenSort_whenListing_thenOrderedByThatColumn() throws Exception {
		AppUser seenNow = tagged("seen");
		AppUser signedInYesterday = tagged("login");
		AppUser studiedLastWeek = tagged("study");
		AppUser idle = tagged("idle");
		jdbc.update("update app_user set last_login_at = now() - interval '30 days' where name like ?", "%" + tag);
		jdbc.update("update app_user set last_login_at = now() - interval '1 day' where id = ?", signedInYesterday.id());
		jdbc.update("insert into user_presence (user_id, last_seen_at) values (?, now())", seenNow.id());
		jdbc.update("""
				insert into profile_stats (user_id, progress_version, streak, longest_streak, active_days_week,
				  questions_learned, questions_week, vocab_learned, last_active_day)
				values (?, 1, 0, 1, 0, 9, 0, 0, current_date - 7)""", studiedLastWeek.id());

		assertThat(ids(list("query=" + tag + "&sort=active_desc")))
			.containsExactly(seenNow.id(), signedInYesterday.id(), studiedLastWeek.id(), idle.id());
		assertThat(ids(list("query=" + tag + "&sort=active_asc")))
			.containsExactly(idle.id(), studiedLastWeek.id(), signedInYesterday.id(), seenNow.id());
		assertThat(ids(list("query=" + tag + "&sort=learned_desc")).getFirst()).isEqualTo(studiedLastWeek.id());
		assertThat(ids(list("query=" + tag + "&sort=joined_asc")))
			.containsExactly(seenNow.id(), signedInYesterday.id(), studiedLastWeek.id(), idle.id());
		String second = list("query=" + tag + "&sort=active_desc&size=2&offset=2");
		assertThat(ids(second)).containsExactly(studiedLastWeek.id(), idle.id());
		assertThat((Object) JsonPath.read(list("query=" + tag + "&sort=active_desc&size=2"), "$.next")).isNull();
		mvc.perform(get("/api/admin/people?sort=nope").with(signedInAs(owner))).andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/people?sort=active_desc&cursor=5").with(signedInAs(owner)))
			.andExpect(status().isBadRequest());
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

	/**
	 * Given a paid member with a 7-day admin extension on top, a member gifted by an admin, a referral-only member, a
	 * contribution-only member and a member whose payment is over but who holds a live gift,
	 * when listing, then each row names the highest-ranked live source (paid > gifted > earned) and flags a live
	 * payment.
	 */
	@Test
	void givenStackedSources_whenListing_thenPrimarySourceIsRankedAndPaidFlagged() throws Exception {
		AppUser paidPlusGift = tagged("paidgift");
		AppUser gifted = tagged("gifted");
		AppUser referred = tagged("referred");
		AppUser contributor = tagged("contrib");
		AppUser lapsed = tagged("lapsed");
		pro(paidPlusGift.id(), "PAYMENT", "now() - interval '20 days'", "now() + interval '10 days'", false);
		pro(paidPlusGift.id(), "MANUAL", "now() - interval '1 day'", "now() + interval '17 days'", false);
		pro(gifted.id(), "INVITE", "now() - interval '2 days'", "now() + interval '5 days'", false);
		pro(gifted.id(), "REFERRAL", "now() - interval '1 day'", "now() + interval '6 days'", false);
		pro(referred.id(), "REFERRAL", "now() - interval '1 day'", "now() + interval '7 days'", false);
		pro(contributor.id(), "CONTRIBUTION", "now() - interval '1 day'", "now() + interval '30 days'", false);
		pro(lapsed.id(), "PAYMENT", "now() - interval '40 days'", "now() - interval '10 days'", false);
		pro(lapsed.id(), "MANUAL", "now() - interval '1 day'", "now() + interval '7 days'", false);

		String body = list("query=" + tag);

		assertThat(proOf(body, paidPlusGift.id())).containsEntry("primarySource", "PAYMENT").containsEntry("paid", true)
			.containsEntry("source", "MANUAL");
		assertThat(proOf(body, gifted.id())).containsEntry("primarySource", "INVITE").containsEntry("paid", false);
		assertThat(proOf(body, referred.id())).containsEntry("primarySource", "REFERRAL").containsEntry("paid", false);
		assertThat(proOf(body, contributor.id())).containsEntry("primarySource", "CONTRIBUTION")
			.containsEntry("paid", false);
		assertThat(proOf(body, lapsed.id())).containsEntry("primarySource", "MANUAL").containsEntry("paid", false);
	}

	/**
	 * Given paid, paid-plus-gift, gifted, revoked-payment and free members, when filtering plan=paid or plan=gifted,
	 * then paid holds every live Pro with a live payment, gifted every other live Pro, and total matches the page.
	 */
	@Test
	void givenPaidAndGiftedPro_whenFilteringByPlan_thenServerSplitsThem() throws Exception {
		AppUser paid = tagged("paid");
		AppUser paidPlusGift = tagged("paidgift");
		AppUser gifted = tagged("gifted");
		AppUser revokedPayment = tagged("revokedpay");
		AppUser free = tagged("free");
		pro(paid.id(), "PAYMENT", "now() - interval '1 day'", "now() + interval '30 days'", false);
		pro(paidPlusGift.id(), "PAYMENT", "now() - interval '1 day'", "now() + interval '30 days'", false);
		pro(paidPlusGift.id(), "MANUAL", "now()", "now() + interval '7 days'", false);
		pro(gifted.id(), "CONTRIBUTION", "now() - interval '1 day'", "now() + interval '30 days'", false);
		pro(revokedPayment.id(), "PAYMENT", "now() - interval '1 day'", "now() + interval '30 days'", true);
		pro(revokedPayment.id(), "MANUAL", "now() - interval '1 day'", "now() + interval '3 days'", false);

		String paidBody = list("query=" + tag + "&plan=paid");
		String giftedBody = list("query=" + tag + "&plan=GIFTED");

		assertThat(ids(paidBody)).containsExactly(paidPlusGift.id(), paid.id());
		assertThat((Integer) JsonPath.read(paidBody, "$.total")).isEqualTo(2);
		assertThat(ids(giftedBody)).containsExactly(revokedPayment.id(), gifted.id());
		assertThat((Integer) JsonPath.read(giftedBody, "$.total")).isEqualTo(2);
		assertThat(ids(list("query=" + tag + "&plan=pro"))).hasSize(4).doesNotContain(free.id());
		assertThat(ids(list("query=" + tag + "&plan=gifted&size=1&offset=1"))).containsExactly(gifted.id());
	}

	/**
	 * Given a paid Max member with gifted Pro frozen behind it, paid Pro, admin-granted Pro, a gift-code Pro, a
	 * referral-only member, an invite-plus-referral member, a free member who owns a notebook and a free member, when
	 * filtering by plan (max, pro_tier, notebook, free) and by source (paid, gifted, earned), then each filter keeps
	 * exactly its rows, the Max row reads tier MAX with Max's own end, and every row counts its notebooks.
	 */
	@Test
	void givenMaxProNotebooksAndSources_whenFilteringByPlanAndSource_thenEachKeepsItsRows() throws Exception {
		AppUser maxPaid = tagged("maxpaid");
		AppUser proPaid = tagged("propaid");
		AppUser granted = tagged("granted");
		AppUser giftCode = tagged("giftcode");
		AppUser referred = tagged("referred");
		AppUser invitedReferred = tagged("invref");
		AppUser notebookOnly = tagged("notebook");
		AppUser free = tagged("free");
		plan(maxPaid.id(), "MAX", "PAYMENT", "now() - interval '1 day'", "now() + interval '30 days'");
		plan(maxPaid.id(), "PRO", "MANUAL", "now() + interval '30 days'", "now() + interval '60 days'");
		plan(proPaid.id(), "PRO", "PAYMENT", "now() - interval '1 day'", "now() + interval '90 days'");
		plan(granted.id(), "PRO", "MANUAL", "now() - interval '1 day'", "now() + interval '30 days'");
		plan(giftCode.id(), "PRO", "GIFT", "now() - interval '1 day'", "now() + interval '7 days'");
		plan(referred.id(), "PRO", "REFERRAL", "now() - interval '1 day'", "now() + interval '7 days'");
		plan(invitedReferred.id(), "PRO", "INVITE", "now() - interval '1 day'", "now() + interval '7 days'");
		plan(invitedReferred.id(), "PRO", "REFERRAL", "now() - interval '1 day'", "now() + interval '9 days'");
		jdbc.update("insert into notebook_entitlement (user_id, notebook, source) values (?, 'java-core', 'PAYMENT'), (?, 'spring', 'PAYMENT')",
				notebookOnly.id(), notebookOnly.id());

		assertThat(ids(list("query=" + tag + "&plan=max"))).containsExactly(maxPaid.id());
		assertThat(ids(list("query=" + tag + "&plan=PRO_TIER"))).containsExactlyInAnyOrder(proPaid.id(), granted.id(),
				giftCode.id(), referred.id(), invitedReferred.id());
		assertThat(ids(list("query=" + tag + "&plan=pro"))).hasSize(6).doesNotContain(notebookOnly.id(), free.id());
		assertThat(ids(list("query=" + tag + "&plan=notebook"))).containsExactly(notebookOnly.id());
		assertThat(ids(list("query=" + tag + "&plan=free"))).containsExactlyInAnyOrder(notebookOnly.id(), free.id());
		assertThat(ids(list("query=" + tag + "&source=paid"))).containsExactlyInAnyOrder(maxPaid.id(), proPaid.id());
		assertThat(ids(list("query=" + tag + "&source=GIFTED"))).containsExactlyInAnyOrder(granted.id(), giftCode.id(),
				invitedReferred.id());
		assertThat(ids(list("query=" + tag + "&source=earned"))).containsExactly(referred.id());
		String paidPro = list("query=" + tag + "&plan=pro_tier&source=paid");
		assertThat(ids(paidPro)).containsExactly(proPaid.id());
		assertThat((Integer) JsonPath.read(paidPro, "$.total")).isEqualTo(1);

		String body = list("query=" + tag);
		Map<String, Object> max = proOf(body, maxPaid.id());
		assertThat(max).containsEntry("tier", "MAX").containsEntry("paid", true);
		assertThat(Instant.parse((String) max.get("tierExpiresAt"))).isBefore(Instant.parse((String) max.get("expiresAt")));
		assertThat(proOf(body, proPaid.id())).containsEntry("tier", "PRO");
		assertThat(row(body, notebookOnly.id())).containsEntry("notebooks", 2).containsEntry("pro", null);
		assertThat(row(body, free.id())).containsEntry("notebooks", 0);
		mvc.perform(get("/api/admin/people?source=vip").with(signedInAs(owner))).andExpect(status().isBadRequest());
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

	private void plan(long userId, String plan, String source, String startsAt, String expiresAt) {
		jdbc.update("insert into entitlement (user_id, plan, source, starts_at, expires_at) values (?, ?, ?, " + startsAt
				+ ", " + expiresAt + ")", userId, plan, source);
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

	@SuppressWarnings("unchecked")
	private static Map<String, Object> proOf(String body, long id) {
		return (Map<String, Object>) row(body, id).get("pro");
	}

	private static Map<String, Object> row(String body, long id) {
		List<Map<String, Object>> rows = JsonPath.read(body, "$.items[?(@.id == " + id + ")]");
		assertThat(rows).hasSize(1);
		return rows.getFirst();
	}

}
