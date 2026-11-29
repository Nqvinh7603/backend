package com.vinhnq.api.turnstile.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.turnstile.domain.TurnstileAction;
import com.vinhnq.api.turnstile.domain.TurnstileRejectedException;
import com.vinhnq.api.turnstile.domain.TurnstileUnavailableException;
import java.net.SocketTimeoutException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/** Siteverify client against a stubbed Cloudflare: every way a token can pass, fail or go unanswered. */
class TurnstileVerifierTest {

	private static final String URL = "https://cf.test/siteverify";

	private static final AppProperties APP = new AppProperties("https://steelreed.com", true, List.of());

	private static final TurnstileProperties ON = new TurnstileProperties("0x4site", "0x4secret", null, URL,
			Duration.ofSeconds(3));

	private RestClient.Builder builder = RestClient.builder();

	private MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

	private TurnstileVerifier verifier(TurnstileProperties props) {
		return new TurnstileVerifier(props, APP, builder);
	}

	private void answer(String json) {
		server.expect(requestTo(URL)).andRespond(withSuccess(json, MediaType.APPLICATION_JSON));
	}

	@Test
	void givenGoodToken_whenVerifying_thenPostsSecretTokenIpAndIdempotencyKeyAndPasses() {
		server.expect(requestTo(URL))
			.andExpect(method(HttpMethod.POST))
			.andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_FORM_URLENCODED))
			.andExpect(request -> {
				String body = URLDecoder.decode(request.getBody().toString(), StandardCharsets.UTF_8);
				assertThat(body).contains("secret=0x4secret", "response=tok-1", "remoteip=203.0.113.9")
					.containsPattern("idempotency_key=[0-9a-f-]{36}");
			})
			.andRespond(withSuccess("{\"success\":true,\"hostname\":\"steelreed.com\",\"action\":\"login\"}",
					MediaType.APPLICATION_JSON));

		assertThatCode(() -> verifier(ON).require("tok-1", TurnstileAction.LOGIN, "203.0.113.9")).doesNotThrowAnyException();
		server.verify();
	}

	@Test
	void givenCloudflareSaysNo_whenVerifying_then400Failed() {
		answer("{\"success\":false,\"error-codes\":[\"invalid-input-response\"]}");
		assertThatThrownBy(() -> verifier(ON).require("tok", TurnstileAction.SIGNUP, "1.2.3.4"))
			.isInstanceOfSatisfying(TurnstileRejectedException.class,
					ex -> assertThat(ex.code()).isEqualTo(TurnstileRejectedException.FAILED));
	}

	@Test
	void givenSpentToken_whenVerifying_then400Failed() {
		answer("{\"success\":false,\"error-codes\":[\"timeout-or-duplicate\"]}");
		assertThatThrownBy(() -> verifier(ON).require("tok", TurnstileAction.LOGIN, null))
			.isInstanceOf(TurnstileRejectedException.class);
	}

	@Test
	void givenTokenFromAnotherHostname_whenVerifying_then400Failed() {
		answer("{\"success\":true,\"hostname\":\"evil.example\",\"action\":\"login\"}");
		assertThatThrownBy(() -> verifier(ON).require("tok", TurnstileAction.LOGIN, null))
			.isInstanceOf(TurnstileRejectedException.class);
	}

	@Test
	void givenTokenFromAnotherForm_whenVerifying_then400Failed() {
		answer("{\"success\":true,\"hostname\":\"steelreed.com\",\"action\":\"signup\"}");
		assertThatThrownBy(() -> verifier(ON).require("tok", TurnstileAction.LOGIN, null))
			.isInstanceOf(TurnstileRejectedException.class);
	}

	@Test
	void givenMissingOrOversizedToken_whenVerifying_then400WithoutCallingCloudflare() {
		assertThatThrownBy(() -> verifier(ON).require(null, TurnstileAction.LOGIN, null))
			.isInstanceOfSatisfying(TurnstileRejectedException.class,
					ex -> assertThat(ex.code()).isEqualTo(TurnstileRejectedException.REQUIRED));
		assertThatThrownBy(() -> verifier(ON).require("  ", TurnstileAction.LOGIN, null))
			.isInstanceOf(TurnstileRejectedException.class);
		assertThatThrownBy(() -> verifier(ON).require("x".repeat(2049), TurnstileAction.LOGIN, null))
			.isInstanceOfSatisfying(TurnstileRejectedException.class,
					ex -> assertThat(ex.code()).isEqualTo(TurnstileRejectedException.FAILED));
		server.verify(); // no request expected
	}

	@Test
	void givenTimeout_whenVerifying_then503FailClosed() {
		server.expect(requestTo(URL)).andRespond(withException(new SocketTimeoutException("Read timed out")));
		assertThatThrownBy(() -> verifier(ON).require("tok", TurnstileAction.FORGOT_PASSWORD, null))
			.isInstanceOf(TurnstileUnavailableException.class);
	}

	@Test
	void givenCloudflare5xxOrOurSecretRejected_whenVerifying_then503() {
		server.expect(requestTo(URL)).andRespond(withServerError());
		answer("{\"success\":false,\"error-codes\":[\"invalid-input-secret\"]}");
		TurnstileVerifier verifier = verifier(ON);
		assertThatThrownBy(() -> verifier.require("tok", TurnstileAction.LOGIN, null))
			.isInstanceOf(TurnstileUnavailableException.class);
		assertThatThrownBy(() -> verifier.require("tok", TurnstileAction.LOGIN, null))
			.isInstanceOf(TurnstileUnavailableException.class);
	}

	@Test
	void givenEitherKeyBlank_thenDisabledPassesEverythingAndHidesTheSiteKey() {
		for (TurnstileProperties off : List.of(new TurnstileProperties("", "secret", null, URL, null),
				new TurnstileProperties("site", " ", null, URL, null), new TurnstileProperties(null, null, null, null, null))) {
			TurnstileVerifier verifier = verifier(off);
			assertThat(verifier.enabled()).isFalse();
			assertThat(verifier.siteKey()).isEmpty();
			assertThatCode(() -> verifier.require(null, TurnstileAction.LOGIN, null)).doesNotThrowAnyException();
		}
		server.verify();
		assertThat(verifier(ON).siteKey()).contains("0x4site");
	}

	@Test
	void givenExplicitHostnames_thenOnlyThoseAreAccepted() {
		TurnstileProperties props = new TurnstileProperties("s", "k", List.of(" WWW.steelreed.com "), URL, null);
		answer("{\"success\":true,\"hostname\":\"www.steelreed.com\",\"action\":\"login\"}");
		answer("{\"success\":true,\"hostname\":\"steelreed.com\",\"action\":\"login\"}");
		TurnstileVerifier verifier = verifier(props);
		assertThatCode(() -> verifier.require("t", TurnstileAction.LOGIN, null)).doesNotThrowAnyException();
		assertThatThrownBy(() -> verifier.require("t", TurnstileAction.LOGIN, null))
			.isInstanceOf(TurnstileRejectedException.class);
	}

	@Test
	void givenCloudflareTestSecret_thenExampleComAndNoActionAreAccepted() {
		TurnstileProperties test = new TurnstileProperties("1x00000000000000000000AA",
				"1x0000000000000000000000000000000AA", null, URL, null);
		answer("{\"success\":true,\"hostname\":\"example.com\",\"error-codes\":[]}");
		assertThatCode(() -> verifier(test).require("XXXX.DUMMY.TOKEN.XXXX", TurnstileAction.LOGIN, null))
			.doesNotThrowAnyException();
	}

	@Test
	void givenRealSecret_thenExampleComIsStillRejected() {
		answer("{\"success\":true,\"hostname\":\"example.com\"}");
		assertThatThrownBy(() -> verifier(ON).require("t", TurnstileAction.LOGIN, null))
			.isInstanceOf(TurnstileRejectedException.class);
	}

}
