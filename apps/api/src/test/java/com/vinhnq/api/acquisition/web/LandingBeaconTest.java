package com.vinhnq.api.acquisition.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.acquisition.application.LandingBeaconService;
import com.vinhnq.api.acquisition.application.LandingBeaconService.Outcome;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

class LandingBeaconTest extends IntegrationTestSupport {

	static final String BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Safari/605.1.15";

	static final Instant NOON_VN = Instant.parse("2026-12-06T05:00:00Z");

	@Autowired
	LandingBeaconService landing;

	@BeforeEach
	void clean() {
		jdbc.update("delete from landing_daily");
	}

	private static String randomIp() {
		ThreadLocalRandom random = ThreadLocalRandom.current();
		return "10." + random.nextInt(256) + "." + random.nextInt(256) + "." + random.nextInt(1, 255);
	}

	private void beaconMvc(String source, String userAgent, String ip) throws Exception {
		mvc.perform(post(LandingBeaconController.PATH).contentType(MediaType.APPLICATION_JSON)
			.content("{\"source\":\"" + source.replace("\"", "\\\"") + "\"}")
			.header("User-Agent", userAgent == null ? "" : userAgent)
			.header("CF-Connecting-IP", ip)).andExpect(status().isNoContent());
	}

	@Test
	void givenSameIpAndSourceTwiceOnOneDay_thenCountedOnce() {
		String ip = randomIp();
		assertThat(landing.record(ip, "threads", BROWSER, NOON_VN)).isEqualTo(Outcome.COUNTED);
		assertThat(landing.record(ip, "threads", BROWSER, NOON_VN.plusSeconds(60))).isEqualTo(Outcome.DUPLICATE);
		assertThat(jdbc.queryForObject("select visitors from landing_daily where source = 'threads'", Integer.class))
			.isEqualTo(1);
	}

	@Test
	void givenTwoDifferentIps_thenCountedTwice() {
		assertThat(landing.record(randomIp(), "direct", BROWSER, NOON_VN)).isEqualTo(Outcome.COUNTED);
		assertThat(landing.record(randomIp(), "direct", BROWSER, NOON_VN)).isEqualTo(Outcome.COUNTED);
		assertThat(jdbc.queryForObject("select visitors from landing_daily where source = 'direct'", Integer.class))
			.isEqualTo(2);
	}

	@Test
	void givenSameIpDifferentSources_thenCountedOncePerSource() {
		String ip = randomIp();
		assertThat(landing.record(ip, "threads", BROWSER, NOON_VN)).isEqualTo(Outcome.COUNTED);
		assertThat(landing.record(ip, "direct", BROWSER, NOON_VN)).isEqualTo(Outcome.COUNTED);
		assertThat(landing.record(ip, "threads", BROWSER, NOON_VN)).isEqualTo(Outcome.DUPLICATE);
		assertThat(jdbc.queryForObject("select visitors from landing_daily where source = 'threads'", Integer.class))
			.isEqualTo(1);
		assertThat(jdbc.queryForObject("select visitors from landing_daily where source = 'direct'", Integer.class))
			.isEqualTo(1);
	}

	@Test
	void givenSameIpAndSource_onNextVietnamDay_thenCountedAgain() {
		String ip = randomIp();
		assertThat(landing.record(ip, "threads", BROWSER, NOON_VN)).isEqualTo(Outcome.COUNTED);
		assertThat(landing.record(ip, "threads", BROWSER, NOON_VN.plus(Duration.ofDays(1))))
			.isEqualTo(Outcome.COUNTED);
		assertThat(jdbc.queryForObject("select coalesce(sum(visitors), 0) from landing_daily where source = 'threads'",
				Integer.class)).isEqualTo(2);
	}

	@Test
	void givenElevenBeaconsInOneHourFromOneIp_thenTheEleventhIsDropped() throws Exception {
		String ip = randomIp();
		String[] sources = { "direct", "threads", "google", "facebook", "unikorn", "viblo.asia", "zalo", "tiktok",
				"youtube", "linkedin", "reddit" };
		for (int i = 0; i < 10; i++) {
			beaconMvc(sources[i], BROWSER, ip);
		}
		int afterTen = jdbc.queryForObject("select coalesce(sum(visitors), 0) from landing_daily", Integer.class);
		beaconMvc(sources[10], BROWSER, ip);
		assertThat(jdbc.queryForObject("select coalesce(sum(visitors), 0) from landing_daily", Integer.class))
			.isEqualTo(afterTen);
	}

	@Test
	void givenBotUserAgent_whenBeaconFires_thenNotCounted() throws Exception {
		int before = jdbc.queryForObject("select count(*) from landing_daily", Integer.class);
		beaconMvc("direct", "curl/8.4.0", randomIp());
		beaconMvc("direct", "", randomIp());
		assertThat(jdbc.queryForObject("select count(*) from landing_daily", Integer.class)).isEqualTo(before);
	}

	@Test
	void givenInvalidSource_whenBeaconFires_thenIgnored() throws Exception {
		beaconMvc("not a valid source!", BROWSER, randomIp());
		assertThat(jdbc.queryForObject("select count(*) from landing_daily", Integer.class)).isZero();
	}

}