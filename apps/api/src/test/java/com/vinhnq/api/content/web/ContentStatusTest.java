package com.vinhnq.api.content.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.FakeCdnConfiguration;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.content.application.CdnPurgeDispatcher;
import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Admin "Nội dung" tab and the internal status map the web instances poll. */
class ContentStatusTest extends IntegrationTestSupport {

	private static final String TOKEN = "test-content-token";

	private String a;

	private String b;

	private String c;

	private String q;

	/** Three posts (two stages, one English-less) and one question, under slugs unique to this test. */
	@BeforeEach
	void catalog() throws Exception {
		jdbc.update("delete from cdn_purge");
		cdn.reset();
		String run = UUID.randomUUID().toString().substring(0, 6);
		a = "alpha-" + run;
		b = "beta-" + run;
		c = "gamma-" + run;
		q = "question-" + run;
		String items = String.join(",",
				item("post", a, "Alpha bài", "Alpha post", "java-basics", "Java cơ bản", "2026-01-03T00:00:00Z", null),
				item("post", b, "Beta bài", null, "java-basics", "Java cơ bản", "2026-01-02T00:00:00Z", null),
				item("post", c, "Gamma bài", "Gamma post", "database", "Database", "2026-01-01T00:00:00Z", "hidden"),
				item("question", q, "Câu hỏi", "A question", "jvm", "JVM", null, null));
		pushCatalog("{\"hash\":\"" + UUID.randomUUID() + "\",\"items\":[" + items + "]}").andExpect(status().isOk())
			.andExpect(jsonPath("$.changed").value(true));
	}

	@Test
	void givenMemberOrEditor_whenUsingContentAdmin_then403_andAdminOrCustomRoleWithPermissionMayChange() throws Exception {
		for (SystemRole role : new SystemRole[] { SystemRole.MEMBER, SystemRole.EDITOR }) {
			AppUser user = existingUser(role);
			mvc.perform(get("/api/admin/content").with(signedInAs(user))).andExpect(status().isForbidden());
			change(user, "{\"items\":[" + ref("post", a) + "],\"status\":\"hidden\"}").andExpect(status().isForbidden());
		}
		mvc.perform(get("/api/admin/content")).andExpect(status().isUnauthorized());

		change(existingUser(SystemRole.ADMIN), "{\"items\":[" + ref("post", a) + "],\"status\":\"hidden\"}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.changed").value(1));

		long roleId = jdbc.queryForObject(
				"insert into role (key, name, rank) values (?, 'Content', 30) returning id", Long.class,
				"C_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase().replace('-', '_'));
		jdbc.update("insert into role_permission (role_id, permission_key) values (?, 'content.manage')", roleId);
		AppUser editor = existingUser();
		jdbc.update("update app_user set role_id = ? where id = ?", roleId, editor.id());
		change(editor, "{\"items\":[" + ref("post", a) + "],\"status\":\"published\"}").andExpect(status().isOk());
		mvc.perform(get("/api/me").with(signedInAs(editor))).andExpect(jsonPath("$.permissions[0]").value("content.manage"));
	}

	@Test
	void givenInternalStatus_whenTokenMissingOrWrong_then401_andRightTokenGetsMapWithEtag() throws Exception {
		mvc.perform(get("/api/internal/content/status")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/internal/content/status").header("X-Content-Token", "wrong")).andExpect(status().isUnauthorized());
		pushCatalog("{\"hash\":\"x\",\"items\":[]}", "wrong").andExpect(status().isUnauthorized());
		// A signed-in owner is not the web app either.
		mvc.perform(get("/api/internal/content/status").with(signedInAs(existingUser(SystemRole.OWNER))))
			.andExpect(status().isForbidden());

		String etag = mvc.perform(get("/api/internal/content/status").header("X-Content-Token", TOKEN))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", containsString("no-store")))
			.andReturn()
			.getResponse()
			.getHeader("ETag");
		mvc.perform(get("/api/internal/content/status").header("X-Content-Token", TOKEN).header("If-None-Match", etag))
			.andExpect(status().isNotModified());

		change(existingUser(SystemRole.OWNER), "{\"items\":[" + ref("post", b) + "],\"status\":\"members\"}")
			.andExpect(status().isOk());
		String body = mvc.perform(get("/api/internal/content/status").header("X-Content-Token", TOKEN).header("If-None-Match", etag))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		List<String> statuses = JsonPath.read(body, "$.items[?(@.slug == '" + b + "')].status");
		assertThat(statuses).containsExactly("members");
	}

	@Test
	void givenThreePosts_whenPagingNewestTwoAtATime_thenKeysetCursorWalksAllAndFiltersNarrow() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String first = mvc.perform(get("/api/admin/content?type=post&size=2&query=" + a.substring(a.indexOf('-')))
			.with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.total").value(3))
			.andExpect(jsonPath("$.items[0].slug").value(a))
			.andExpect(jsonPath("$.items[1].slug").value(b))
			.andReturn()
			.getResponse()
			.getContentAsString();
		String next = JsonPath.read(first, "$.next");
		mvc.perform(get("/api/admin/content?type=post&size=2&query=" + a.substring(a.indexOf('-')) + "&cursor=" + next)
			.with(signedInAs(owner)))
			.andExpect(jsonPath("$.items.length()").value(1))
			.andExpect(jsonPath("$.items[0].slug").value(c))
			.andExpect(jsonPath("$.items[0].frontmatter.status").value("hidden"))
			.andExpect(jsonPath("$.next").doesNotExist());
		// The cursor of one order is refused by another.
		mvc.perform(get("/api/admin/content?sort=title&cursor=" + next).with(signedInAs(owner)))
			.andExpect(status().isBadRequest());
		// Numbered pages jump by offset; "show all" asks for up to 1000 at once.
		String filter = "/api/admin/content?type=post&query=" + a.substring(a.indexOf('-'));
		mvc.perform(get(filter + "&size=2&offset=2").with(signedInAs(owner)))
			.andExpect(jsonPath("$.total").value(3))
			.andExpect(jsonPath("$.items.length()").value(1))
			.andExpect(jsonPath("$.items[0].slug").value(c));
		mvc.perform(get(filter + "&size=1000").with(signedInAs(owner))).andExpect(jsonPath("$.items.length()").value(3));
		mvc.perform(get(filter + "&size=1001").with(signedInAs(owner))).andExpect(status().isBadRequest());
		mvc.perform(get(filter + "&offset=1&cursor=" + next).with(signedInAs(owner))).andExpect(status().isBadRequest());

		String run = a.substring(a.indexOf('-'));
		mvc.perform(get("/api/admin/content?lang=en&type=post&query=" + run).with(signedInAs(owner)))
			.andExpect(jsonPath("$.total").value(2));
		mvc.perform(get("/api/admin/content?group=java-basics&query=" + run).with(signedInAs(owner)))
			.andExpect(jsonPath("$.total").value(2));
		mvc.perform(get("/api/admin/content?status=hidden&query=" + run).with(signedInAs(owner)))
			.andExpect(jsonPath("$.items[0].slug").value(c));
		mvc.perform(get("/api/admin/content?sort=title&query=" + run).with(signedInAs(owner)))
			.andExpect(jsonPath("$.items[0].slug").value(a))
			.andExpect(jsonPath("$.items[2].slug").value(q))
			.andExpect(jsonPath("$.items[3].slug").value(c));
		mvc.perform(get("/api/admin/content/groups").with(signedInAs(owner)))
			.andExpect(jsonPath("$[?(@.key == 'java-basics')].count").value(org.hamcrest.Matchers.hasItem(2)));
	}

	@Test
	void givenChanges_whenApplied_thenAuditedVersionMovesAndRulesHold() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String before = version();

		change(owner, "{\"items\":[" + ref("post", a) + "," + ref("post", b) + "],\"status\":\"hidden\",\"featured\":true}")
			.andExpect(jsonPath("$.changed").value(2));
		assertThat(version()).isNotEqualTo(before);
		assertThat(auditRows("content.status.set", "post:" + a)).isEqualTo(1);
		assertThat(auditRows("content.status.set", "post:" + b)).isEqualTo(1);

		// English-only override on top of the shared row; the admin row shows both.
		change(owner, "{\"items\":[" + ref("post", a) + "],\"lang\":\"en\",\"status\":\"published\"}").andExpect(status().isOk());
		mvc.perform(get("/api/admin/content?query=" + a).with(signedInAs(owner)))
			.andExpect(jsonPath("$.items[0].shared.status").value("hidden"))
			.andExpect(jsonPath("$.items[0].shared.featured").value(true))
			.andExpect(jsonPath("$.items[0].shared.updatedBy").value(owner.email()))
			.andExpect(jsonPath("$.items[0].languages.en.status").value("published"));
		mvc.perform(get("/api/admin/content/item?type=post&slug=" + a).with(signedInAs(owner)))
			.andExpect(jsonPath("$.shared.status").value("hidden"))
			.andExpect(jsonPath("$.languages.en.status").value("published"));
		mvc.perform(get("/api/admin/content/item?type=post&slug=" + a).with(signedInAs(existingUser())))
			.andExpect(status().isForbidden());

		// Rules: questions are never featured, hidden items have no schedule, unknown items are 404, empty is 400.
		change(owner, "{\"items\":[" + ref("question", q) + "],\"featured\":true}").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.detail").value("Only posts can be featured"));
		change(owner, "{\"items\":[" + ref("post", a) + "],\"status\":\"hidden\",\"publishAt\":\"2030-01-01T00:00:00Z\"}")
			.andExpect(status().isBadRequest());
		change(owner, "{\"items\":[" + ref("post", "no-such-post") + "],\"status\":\"hidden\"}").andExpect(status().isNotFound());
		change(owner, "{\"items\":[" + ref("post", a) + "]}").andExpect(status().isBadRequest());
		change(owner, "{\"items\":[" + ref("post", a) + "],\"status\":\"secret\"}").andExpect(status().isBadRequest());
		change(owner, "{\"items\":[" + ref("post", "Bad Slug") + "],\"status\":\"hidden\"}").andExpect(status().isBadRequest());

		// Inheriting every field deletes the row; reset drops the remaining language row and is audited.
		change(owner, "{\"items\":[" + ref("post", b) + "],\"status\":\"inherit\",\"featured\":\"inherit\"}").andExpect(status().isOk());
		assertThat(rows(b)).isZero();
		mvc.perform(post("/api/admin/content/status/reset").with(signedInAs(owner))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"items\":[" + ref("post", a) + "]}")).andExpect(jsonPath("$.changed").value(2));
		assertThat(rows(a)).isZero();
		assertThat(auditRows("content.status.reset", "post:" + a)).isEqualTo(1);
	}

	@Test
	void givenFutureSchedule_whenTimePasses_thenScheduledFilterAndVersionFollow() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String at = Instant.now().plus(2, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS).toString();
		change(owner, "{\"items\":[" + ref("post", a) + "],\"status\":\"published\",\"publishAt\":\"" + at + "\"}")
			.andExpect(status().isOk());
		mvc.perform(get("/api/admin/content?status=scheduled&query=" + a).with(signedInAs(owner)))
			.andExpect(jsonPath("$.total").value(1));
		mvc.perform(get("/api/admin/content?status=published&query=" + a).with(signedInAs(owner)))
			.andExpect(jsonPath("$.total").value(0));

		String before = version();
		jdbc.update("update content_status set publish_at = now() - interval '1 minute' where slug = ?", a);
		assertThat(version()).as("a schedule falling due changes the version without any edit").isNotEqualTo(before);
		mvc.perform(get("/api/admin/content?status=published&query=" + a).with(signedInAs(owner)))
			.andExpect(jsonPath("$.total").value(1));

		// Hiding a scheduled item drops the schedule.
		change(owner, "{\"items\":[" + ref("post", a) + "],\"status\":\"hidden\"}").andExpect(status().isOk());
		assertThat(jdbc.queryForObject("select publish_at from content_status where slug = ?", Object.class, a)).isNull();
	}

	@Test
	void givenSameCatalogHash_whenPushedAgain_thenNoChange() throws Exception {
		String hash = UUID.randomUUID().toString();
		String body = "{\"hash\":\"" + hash + "\",\"items\":[" + item("post", a, "A", null, "x", "X", null, null) + "]}";
		pushCatalog(body).andExpect(jsonPath("$.changed").value(true));
		pushCatalog(body).andExpect(jsonPath("$.changed").value(false));
		pushCatalog("{\"hash\":\"h2\",\"items\":[" + item("post", a, "A", null, "x", "X", null, null) + ","
				+ item("post", a, "A", null, "x", "X", null, null) + "]}").andExpect(status().isBadRequest());
	}

	@Test
	void givenStatusChange_whenOutboxRuns_thenItemAndListUrlsArePurgedInBatchesOfThirty() throws Exception {
		drainPurges();
		change(existingUser(SystemRole.OWNER), "{\"items\":[" + ref("post", a) + "," + ref("question", q) + "],\"status\":\"hidden\"}")
			.andExpect(status().isOk());
		assertThat(cdn.calls()).as("the admin request never calls Cloudflare itself").isEmpty();

		drainPurges();
		String base = "http://localhost:3000";
		assertThat(cdn.purged()).contains(base + "/posts/" + a + "/", base + "/en/posts/" + a + "/", base + "/", base + "/en/",
				base + "/posts/", base + "/en/posts/", base + "/sitemap.xml", base + "/sitemaps/posts-vi-1.xml",
				base + "/vocab/", base + "/search/questions/", base + "/sitemaps/interview-en-1.xml");
		assertThat(cdn.calls()).allSatisfy(call -> assertThat(call).hasSizeLessThanOrEqualTo(30));
		assertThat(cdn.purged()).doesNotHaveDuplicates();
		assertThat(purgeRows()).isZero();
	}

	@Test
	void givenCloudflareFails_whenPurging_thenRowsRetryWithBackoffAndSucceedLater() throws Exception {
		drainPurges();
		change(existingUser(SystemRole.OWNER), "{\"items\":[" + ref("post", b) + "],\"status\":\"members\"}").andExpect(status().isOk());
		// not_before comes from the JVM clock, "due" from the Postgres container's: make the rows due by the DB's clock.
		jdbc.update("update cdn_purge set not_before = now()");
		cdn.failNext(1);
		purgeDispatcher.purgeDue();
		assertThat(cdn.calls()).isEmpty();
		// One batch is at most CdnPurger.MAX_URLS rows; with many posts in the shared test DB a change can enqueue more
		// (sitemap pages), so only the rows of that failed batch are checked: each was tried once and pushed back.
		assertThat(jdbc.queryForObject("select max(attempts) from cdn_purge", Integer.class)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from cdn_purge where attempts = 1", Integer.class)).isPositive();
		assertThat(jdbc.queryForObject("select bool_and(not_before > now()) from cdn_purge where attempts = 1",
				Boolean.class)).isTrue();

		jdbc.update("update cdn_purge set not_before = now()");
		drainPurges();
		assertThat(cdn.purged()).contains("http://localhost:3000/posts/" + b + "/");
		assertThat(purgeRows()).isZero();
	}

	@Test
	void givenNoCloudflareConfig_whenPurging_thenRowsAreDroppedWithoutCalls() throws Exception {
		drainPurges();
		change(existingUser(SystemRole.OWNER), "{\"items\":[" + ref("post", c) + "],\"status\":\"published\"}").andExpect(status().isOk());
		cdn.enabled(false);
		drainPurges();
		assertThat(cdn.calls()).isEmpty();
		assertThat(purgeRows()).isZero();
	}

	@Test
	void givenScheduledPublishFallsDue_whenCheckRuns_thenItsUrlsArePurgedOnce() throws Exception {
		drainPurges();
		String at = Instant.now().plus(1, ChronoUnit.HOURS).truncatedTo(ChronoUnit.SECONDS).toString();
		change(existingUser(SystemRole.OWNER), "{\"items\":[" + ref("post", c) + "],\"status\":\"published\",\"publishAt\":\"" + at + "\"}")
			.andExpect(status().isOk());
		drainPurges();
		jdbc.update("update content_state set schedule_checked_at = now() - interval '1 minute'");
		jdbc.update("update content_status set publish_at = now() - interval '10 seconds' where slug = ?", c);

		assertThat(contentService.enqueueDueSchedules()).isGreaterThanOrEqualTo(1);
		assertThat(contentService.enqueueDueSchedules()).as("checked once").isZero();
		drainPurges();
		assertThat(cdn.purged()).contains("http://localhost:3000/posts/" + c + "/", "http://localhost:3000/posts/");
	}

	@Autowired
	private FakeCdnConfiguration.FakeCdn cdn;

	@Autowired
	private CdnPurgeDispatcher purgeDispatcher;

	@Autowired
	private ContentStatusService contentService;

	/** Sends everything due, then forgets what was sent so the test sees only its own purges afterwards. */
	private void drainPurges() {
		jdbc.update("update cdn_purge set not_before = now() where not_before > now() and attempts = 0");
		while (purgeDispatcher.purgeDue() > 0) {
			// drain
		}
	}

	private int purgeRows() {
		return jdbc.queryForObject("select count(*) from cdn_purge", Integer.class);
	}

	private ResultActions change(AppUser actor, String json) throws Exception {
		return mvc.perform(put("/api/admin/content/status").with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private ResultActions pushCatalog(String json) throws Exception {
		return pushCatalog(json, TOKEN);
	}

	private ResultActions pushCatalog(String json, String token) throws Exception {
		return mvc.perform(put("/api/internal/content/catalog").header("X-Content-Token", token)
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private String version() throws Exception {
		String body = mvc.perform(get("/api/internal/content/status").header("X-Content-Token", TOKEN))
			.andReturn()
			.getResponse()
			.getContentAsString();
		return JsonPath.read(body, "$.version");
	}

	private int rows(String slug) {
		return jdbc.queryForObject("select count(*) from content_status where slug = ?", Integer.class, slug);
	}

	private static String ref(String type, String slug) {
		return "{\"type\":\"" + type + "\",\"slug\":\"" + slug + "\"}";
	}

	private static String item(String type, String slug, String vi, String en, String group, String label, String date,
			String status) {
		return "{\"type\":\"" + type + "\",\"slug\":\"" + slug + "\",\"titleVi\":" + quote(vi) + ",\"titleEn\":" + quote(en)
				+ ",\"group\":\"" + group + "\",\"groupLabel\":\"" + label + "\",\"date\":" + quote(date) + ",\"status\":"
				+ quote(status) + ",\"featured\":false}";
	}

	private static String quote(String value) {
		return value == null ? "null" : "\"" + value + "\"";
	}

}
