package com.vinhnq.api.shared.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class HumanNavigationTest {

	static final String BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Safari/605.1.15";

	@Test
	void givenBrowserNavigation_thenHuman() {
		assertThat(HumanNavigation.isHuman(BROWSER, "text/html,*/*", "document", null, null, null)).isTrue();
	}

	@Test
	void givenCrawlerOrEmptyUa_thenNotHuman() {
		assertThat(HumanNavigation.isHuman("", "text/html", "document", null, null, null)).isFalse();
		assertThat(HumanNavigation.isHuman(null, "text/html", "document", null, null, null)).isFalse();
		assertThat(
				HumanNavigation.isHuman("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
						"text/html", "document", null, null, null))
			.isFalse();
		assertThat(HumanNavigation.isHuman("python-requests/2.31.0", "text/html", "document", null, null, null))
			.isFalse();
	}

	@Test
	void givenNonHtmlAccept_thenNotHuman() {
		assertThat(HumanNavigation.isHuman(BROWSER, "application/json", null, null, null, null)).isFalse();
	}

}