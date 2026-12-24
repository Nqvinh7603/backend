package com.vinhnq.api.activation.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.activation.application.GuestFunnelService;
import com.vinhnq.api.user.domain.AppUser;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** POST /api/funnel/guest: the quick level test, the on-call game, the job-ad plan and the mentor page counted for visitors without an account. */
class GuestFunnelTest extends IntegrationTestSupport {

	@Autowired
	GuestFunnelService guests;

	private static String randomIp() {
		ThreadLocalRandom random = ThreadLocalRandom.current();
		return "10." + random.nextInt(256) + "." + random.nextInt(256) + "." + random.nextInt(1, 255);
	}

	private static String browser() {
		return "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1 t/" + UUID.randomUUID();
	}

	private static MockHttpServletRequestBuilder report(String event, String detail, String ip, String agent) {
		return post("/api/funnel/guest").contentType(MediaType.APPLICATION_JSON)
			.content("{\"event\":\"" + event + "\",\"detail\":\"" + detail + "\"}")
			.header("User-Agent", agent)
			.header("CF-Connecting-IP", ip);
	}

	private int rows(String event) {
		return jdbc.queryForObject("select count(*) from funnel_event where event = ?", Integer.class, event);
	}

	/** Given a guest without a session or CSRF token, when they start twice, then one hashed row and no user id. */
	@Test
	void givenGuest_whenStartingTwice_thenCountedOnceAsAHash() throws Exception {
		String ip = randomIp();
		String agent = browser();
		int before = rows("quick_test_started");
		for (int i = 0; i < 2; i++) {
			mvc.perform(report("quick_test_started", "", ip, agent)).andExpect(status().isNoContent());
		}
		assertThat(rows("quick_test_started")).isEqualTo(before + 1);
		assertThat(jdbc.queryForObject(
				"select count(*) from funnel_event where event = 'quick_test_started' and (user_id is not null or subject like '%' || ? || '%')",
				Integer.class, ip)).isZero();
	}

	/** Given a finished test, when the level is known it is kept; anything else (senior, junk) is stored empty. */
	@Test
	void givenFinished_whenReported_thenOnlyKnownLevelsAreKept() {
		int junk = jdbc.queryForObject(
				"select count(*) from funnel_event where event = 'quick_test_finished' and detail not in ('', 'junior', 'middle')",
				Integer.class);
		assertThat(guests.record("quick_test_finished", "middle", randomIp(), browser())).isTrue();
		assertThat(guests.record("quick_test_finished", "senior", randomIp(), browser())).isTrue();
		assertThat(jdbc.queryForObject(
				"select count(*) from funnel_event where event = 'quick_test_finished' and detail not in ('', 'junior', 'middle')",
				Integer.class)).isEqualTo(junk).isZero();
	}

	/** Given an event outside the quick test or a bot, when reported, then nothing is counted and the answer is still 204. */
	@Test
	void givenOtherEventOrBot_whenReported_thenIgnored() throws Exception {
		int orders = rows("order_confirmed");
		int started = rows("quick_test_started");
		mvc.perform(report("order_confirmed", "", randomIp(), browser())).andExpect(status().isNoContent());
		mvc.perform(report("quick_test_started", "", randomIp(), "facebookexternalhit/1.1"))
			.andExpect(status().isNoContent());
		assertThat(rows("order_confirmed")).isEqualTo(orders);
		assertThat(rows("quick_test_started")).isEqualTo(started);
	}

	/** Given a signed-in member, when their browser reports the quick test, then it is not counted as a guest. */
	@Test
	void givenMember_whenReporting_thenNotCounted() throws Exception {
		AppUser member = existingUser();
		int before = rows("quick_test_started");
		mvc.perform(report("quick_test_started", "", randomIp(), browser()).with(signedInAs(member)))
			.andExpect(status().isNoContent());
		assertThat(rows("quick_test_started")).isEqualTo(before);
	}

	/** Given one address rotating its user agent, when it reports past the daily cap, then only 20 rows are added. */
	@Test
	void givenOneAddress_whenPastTheDailyCap_thenDropped() {
		String ip = randomIp();
		int counted = 0;
		for (int i = 0; i < 25; i++) {
			counted += guests.record("quick_test_shared", "", ip, browser()) ? 1 : 0;
		}
		assertThat(counted).isEqualTo(20);
	}

	/** Given a guest playing the on-call game, when each step is reported twice, then one row per step, detail dropped. */
	@ParameterizedTest
	@ValueSource(strings = { "night_shift_started", "night_shift_finished", "night_shift_shared" })
	void givenGuest_whenPlayingTheNightShift_thenEachStepCountedOnceWithoutDetail(String event) throws Exception {
		String ip = randomIp();
		String agent = browser();
		int before = rows(event);
		for (int i = 0; i < 2; i++) {
			mvc.perform(report(event, "middle", ip, agent)).andExpect(status().isNoContent());
		}
		assertThat(rows(event)).isEqualTo(before + 1);
		assertThat(jdbc.queryForObject("select count(*) from funnel_event where event = ? and (detail <> '' or user_id is not null)",
				Integer.class, event)).isZero();
	}

	/** Given a member or a bot, when the on-call game is reported, then nothing is counted. */
	@Test
	void givenMemberOrBot_whenPlayingTheNightShift_thenNotCounted() throws Exception {
		AppUser member = existingUser();
		int before = rows("night_shift_finished");
		mvc.perform(report("night_shift_finished", "", randomIp(), browser()).with(signedInAs(member)))
			.andExpect(status().isNoContent());
		mvc.perform(report("night_shift_finished", "", randomIp(), "facebookexternalhit/1.1"))
			.andExpect(status().isNoContent());
		assertThat(rows("night_shift_finished")).isEqualTo(before);
	}

	/** Given a guest who turned a job ad into a plan, when each step is reported, then counted once; only levels are kept. */
	@ParameterizedTest
	@CsvSource({ "jd_read, senior, senior", "jd_read, java kafka, ''", "jd_saved, senior, ''", "jd_shared, senior, ''" })
	void givenGuest_whenUsingAJobAd_thenCountedOnceWithTheLevelOnly(String event, String detail, String kept)
			throws Exception {
		String ip = randomIp();
		String agent = browser();
		int before = rows(event);
		for (int i = 0; i < 2; i++) {
			mvc.perform(report(event, detail, ip, agent)).andExpect(status().isNoContent());
		}
		assertThat(rows(event)).isEqualTo(before + 1);
		assertThat(jdbc.queryForObject(
				"select detail from funnel_event where event = ? order by created_at desc limit 1", String.class, event))
			.isEqualTo(kept);
	}

	/** Given the mentor page, when a guest and a member each open it and send the form twice, then each counts once. */
	@ParameterizedTest
	@ValueSource(strings = { "mentor_viewed", "mentor_sent" })
	void givenGuestAndMember_whenUsingTheMentorPage_thenEachCountedOnce(String event) throws Exception {
		String ip = randomIp();
		String agent = browser();
		AppUser member = existingUser();
		int before = rows(event);
		for (int i = 0; i < 2; i++) {
			mvc.perform(report(event, "senior", ip, agent)).andExpect(status().isNoContent());
			mvc.perform(post("/api/funnel/events").contentType(MediaType.APPLICATION_JSON)
				.content("{\"event\":\"" + event + "\",\"detail\":\"\"}")
				.with(signedInAs(member))
				.with(xsrf())).andExpect(status().isNoContent());
		}
		assertThat(rows(event)).isEqualTo(before + 2);
		assertThat(jdbc.queryForObject("select count(*) from funnel_event where event = ? and detail <> ''", Integer.class,
				event)).isZero();
		assertThat(jdbc.queryForObject("select count(*) from funnel_event where event = ? and user_id = ?", Integer.class,
				event, member.id())).isEqualTo(1);
	}

}
