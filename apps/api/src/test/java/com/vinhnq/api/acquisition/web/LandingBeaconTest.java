package com.vinhnq.api.acquisition.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class LandingBeaconTest extends IntegrationTestSupport {

	static final String BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Safari/605.1.15";

	@BeforeEach
	void clean() {
		jdbc.update("delete from landing_daily");
	}

	@Test
	void givenFirstVisitWithRef_whenBeaconFires_thenCountedOnce() throws Exception {
		beacon("threads", BROWSER);
		assertThat(jdbc.queryForObject("select visitors from landing_daily where source = 'threads'", Integer.class))
			.isEqualTo(1);
	}

	@Test
	void givenBotUserAgent_whenBeaconFires_thenNotCounted() throws Exception {
		int before = jdbc.queryForObject("select count(*) from landing_daily", Integer.class);
		beacon("direct", "curl/8.4.0");
		beacon("direct", "");
		assertThat(jdbc.queryForObject("select count(*) from landing_daily", Integer.class)).isEqualTo(before);
	}

	@Test
	void givenInvalidSource_whenBeaconFires_thenIgnored() throws Exception {
		beacon("not a valid source!", BROWSER);
		assertThat(jdbc.queryForObject("select count(*) from landing_daily", Integer.class)).isZero();
	}

	private void beacon(String source, String userAgent) throws Exception {
		mvc.perform(post(LandingBeaconController.PATH).contentType(MediaType.APPLICATION_JSON)
			.content("{\"source\":\"" + source.replace("\"", "\\\"") + "\"}")
			.header("User-Agent", userAgent == null ? "" : userAgent))
			.andExpect(status().isNoContent());
	}

}