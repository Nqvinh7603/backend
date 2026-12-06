package com.vinhnq.api.readcount.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.readcount.application.ReadCountJob;
import com.vinhnq.api.readcount.application.ReadCountService;
import com.vinhnq.api.readcount.application.ReadCountService.Outcome;
import java.time.Duration;
import java.time.Instant;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/**
 * Given a post in the catalog, When readers send the read beacon, Then each reader counts once per post and Vietnam
 * day, bots / unknown posts / an address past its daily cap are dropped, the rollup adds new reads to the totals
 * exactly once, and the public endpoint lists only posts past the threshold, cacheable and without a cookie.
 */
class ReadCountTest extends IntegrationTestSupport {

	static final String BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

	static final Instant NOON = Instant.parse("2026-12-06T05:00:00Z"); // 12:00 in Vietnam

	@Autowired
	ReadCountService reads;

	@Autowired
	ReadCountJob job;

	@BeforeEach
	void clean() {
		jdbc.update("delete from post_read");
		jdbc.update("delete from post_read_total");
		jdbc.update("update post_read_rollup set last_id = 0, rolled_at = null");
		jdbc.update("delete from content_item where slug in ('read-me', 'popular-post')");
		for (String slug : new String[] { "read-me", "popular-post" }) {
			jdbc.update("""
					insert into content_item (content_type, slug, title_vi, group_key, group_label, sort_date, sort_title)
					values ('post', ?, 'Bài', 'g', 'G', now(), 'bài')
					""", slug);
		}
	}

	private int rows(String slug) {
		return jdbc.queryForObject("select count(*) from post_read where slug = ?", Integer.class, slug);
	}

	private void beacon(String body, String userAgent, String ip) throws Exception {
		mvc.perform(post("/api/posts/reads").contentType(MediaType.APPLICATION_JSON)
			.content(body)
			.header("User-Agent", userAgent)
			.header("CF-Connecting-IP", ip)).andExpect(status().isNoContent());
	}

	@Test
	void givenSameVisitor_whenReadTwiceSameDay_thenCountedOnce_andNextDayCountsAgain() {
		assertThat(reads.record("read-me", "visitor-aaaa", "10.0.0.1", BROWSER, NOON)).isEqualTo(Outcome.COUNTED);
		assertThat(reads.record("read-me", "visitor-aaaa", "10.0.0.1", BROWSER, NOON.plusSeconds(3600)))
			.isEqualTo(Outcome.ALREADY_COUNTED);
		assertThat(rows("read-me")).isEqualTo(1);

		assertThat(reads.record("read-me", "visitor-aaaa", "10.0.0.1", BROWSER, NOON.plus(Duration.ofDays(1))))
			.isEqualTo(Outcome.COUNTED);
		assertThat(reads.record("read-me", "visitor-bbbb", "10.0.0.1", BROWSER, NOON)).isEqualTo(Outcome.COUNTED);
		assertThat(rows("read-me")).isEqualTo(3);
		// No raw IP or visitor id is stored.
		assertThat(jdbc.queryForObject("select count(*) from post_read where visitor_hash like '%visitor%' or ip_hash like '10.%'",
				Integer.class)).isZero();
	}

	@Test
	void givenNoVisitorId_thenIpAndAgentIdentifyTheReader() {
		assertThat(reads.record("read-me", null, "10.0.0.2", BROWSER, NOON)).isEqualTo(Outcome.COUNTED);
		assertThat(reads.record("read-me", "<bad id>", "10.0.0.2", BROWSER, NOON)).isEqualTo(Outcome.ALREADY_COUNTED);
	}

	@Test
	void givenBotOrUnknownPost_whenBeacon_then204AndNothingCounted() throws Exception {
		beacon("{\"slug\":\"read-me\",\"visitor\":\"visitor-cccc\"}", "Googlebot/2.1 (+http://www.google.com/bot.html)", "10.0.0.3");
		beacon("{\"slug\":\"read-me\",\"visitor\":\"visitor-cccc\"}", "Mozilla/5.0 (compatible; bingbot/2.0)", "10.0.0.3");
		beacon("{\"slug\":\"read-me\",\"visitor\":\"visitor-cccc\"}", "curl/8.4.0", "10.0.0.3");
		beacon("{\"slug\":\"no-such-post\",\"visitor\":\"visitor-cccc\"}", BROWSER, "10.0.0.3");
		beacon("{\"slug\":\"../etc\",\"visitor\":\"visitor-cccc\"}", BROWSER, "10.0.0.3");
		assertThat(jdbc.queryForObject("select count(*) from post_read", Integer.class)).isZero();

		// A guest without any session or CSRF token is counted.
		beacon("{\"slug\":\"read-me\",\"visitor\":\"visitor-cccc\"}", BROWSER, "10.0.0.3");
		assertThat(rows("read-me")).isEqualTo(1);
	}

	@Test
	void givenOneAddress_whenPastDailyCap_thenFurtherReadsDropped() {
		for (int i = 0; i < 3; i++) {
			assertThat(reads.record("read-me", "visitor-cap-" + i, "10.0.0.4", BROWSER, NOON)).isEqualTo(Outcome.COUNTED);
		}
		assertThat(reads.record("read-me", "visitor-cap-9", "10.0.0.4", BROWSER, NOON)).isEqualTo(Outcome.IP_CAP);
		assertThat(reads.record("read-me", "visitor-cap-9", "10.0.0.5", BROWSER, NOON)).isEqualTo(Outcome.COUNTED);
	}

	@Test
	void givenNewReads_whenRollupRuns_thenAddedOnce_andTooFreshRowsWait_andOldRowsPurged() {
		reads.record("read-me", "visitor-r1", "10.0.1.1", BROWSER, NOON);
		reads.record("read-me", "visitor-r2", "10.0.1.2", BROWSER, NOON);
		reads.record("popular-post", "visitor-r1", "10.0.1.1", BROWSER, NOON);

		// Rows younger than the settle window wait for the next run.
		assertThat(job.run(NOON.plusSeconds(10))).isZero();
		assertThat(job.run(NOON.plus(Duration.ofMinutes(10)))).isEqualTo(2);
		assertThat(total("read-me")).isEqualTo(2);
		assertThat(total("popular-post")).isEqualTo(1);

		// Running again adds nothing; a new read is added on top.
		assertThat(job.run(NOON.plus(Duration.ofMinutes(20)))).isZero();
		reads.record("read-me", "visitor-r3", "10.0.1.3", BROWSER, NOON.plus(Duration.ofMinutes(21)));
		job.run(NOON.plus(Duration.ofMinutes(30)));
		assertThat(total("read-me")).isEqualTo(3);

		// Days past the retention are dropped once rolled up; the totals stay.
		job.run(NOON.plus(Duration.ofDays(4)));
		assertThat(jdbc.queryForObject("select count(*) from post_read", Integer.class)).isZero();
		assertThat(total("read-me")).isEqualTo(3);
	}

	@Test
	void givenTotals_whenGetPublicEndpoint_thenOnlyPostsPastThreshold_cacheable_andNoCookie() throws Exception {
		jdbc.update("insert into post_read_total (slug, total) values ('popular-post', 1234), ('read-me', 49)");
		mvc.perform(get("/api/posts/reads"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$['popular-post']").value(1234))
			.andExpect(jsonPath("$['read-me']").doesNotExist())
			.andExpect(header().string("Cache-Control", Matchers.containsString("public")))
			.andExpect(header().string("Cache-Control", Matchers.containsString("max-age=300")))
			.andExpect(header().doesNotExist("Set-Cookie"));
	}

	private long total(String slug) {
		return jdbc.queryForObject("select total from post_read_total where slug = ?", Long.class, slug);
	}

}
