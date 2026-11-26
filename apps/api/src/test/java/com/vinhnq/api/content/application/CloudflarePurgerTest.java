package com.vinhnq.api.content.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.time.Duration;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/** Cloudflare purge-by-URL client against a mocked Cloudflare API. */
class CloudflarePurgerTest {

	private static final CdnProperties PROPS = new CdnProperties("zone123", "token-abc", Duration.ZERO, "https://cf.test/client/v4");

	@Test
	void givenUrls_whenPurging_thenPostsFilesWithBearerTokenToTheZone() {
		RestClient.Builder builder = RestClient.builder();
		MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
		server.expect(requestTo("https://cf.test/client/v4/zones/zone123/purge_cache"))
			.andExpect(method(HttpMethod.POST))
			.andExpect(header("Authorization", "Bearer token-abc"))
			.andExpect(content().json("{\"files\":[\"https://steelreed.com/posts/a/\",\"https://steelreed.com/\"]}"))
			.andRespond(withSuccess("{\"success\":true,\"errors\":[],\"result\":{\"id\":\"x\"}}", MediaType.APPLICATION_JSON));

		new CloudflarePurger(PROPS, builder).purge(List.of("https://steelreed.com/posts/a/", "https://steelreed.com/"));
		server.verify();
	}

	@Test
	void givenCloudflareRefusesOrFails_whenPurging_thenThrowsSoTheOutboxRetries() {
		RestClient.Builder builder = RestClient.builder();
		MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
		server.expect(requestTo("https://cf.test/client/v4/zones/zone123/purge_cache"))
			.andRespond(withSuccess("{\"success\":false,\"errors\":[{\"code\":10000,\"message\":\"Authentication error\"}]}", MediaType.APPLICATION_JSON));
		server.expect(requestTo("https://cf.test/client/v4/zones/zone123/purge_cache")).andRespond(withServerError());
		CloudflarePurger purger = new CloudflarePurger(PROPS, builder);

		assertThatThrownBy(() -> purger.purge(List.of("https://steelreed.com/"))).hasMessageContaining("Authentication error");
		assertThatThrownBy(() -> purger.purge(List.of("https://steelreed.com/"))).isInstanceOf(RuntimeException.class);
		assertThatThrownBy(() -> purger.purge(Collections.nCopies(31, "https://steelreed.com/")))
			.isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void givenMissingZoneOrToken_thenDisabled() {
		assertThat(new CloudflarePurger(new CdnProperties("zone", "", null, null)).enabled()).isFalse();
		assertThat(new CloudflarePurger(new CdnProperties(null, "t", null, null)).enabled()).isFalse();
		assertThat(new CloudflarePurger(PROPS).enabled()).isTrue();
	}

	@Test
	void backoffGrowsAndIsCapped() {
		assertThat(CdnPurgeDispatcher.backoff(1)).isEqualTo(Duration.ofSeconds(10));
		assertThat(CdnPurgeDispatcher.backoff(2)).isEqualTo(Duration.ofSeconds(30));
		assertThat(CdnPurgeDispatcher.backoff(20)).isEqualTo(Duration.ofHours(1));
	}

}
