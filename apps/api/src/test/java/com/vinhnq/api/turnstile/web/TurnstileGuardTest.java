package com.vinhnq.api.turnstile.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sun.net.httpserver.HttpServer;
import com.vinhnq.api.IntegrationTestSupport;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * The password endpoints with Turnstile on, against a local stand-in for siteverify: the check runs before any
 * account logic, a failed check never counts as a failed login, and an unreachable Cloudflare fails closed.
 */
class TurnstileGuardTest extends IntegrationTestSupport {

	private static final String OK = "{\"success\":true,\"hostname\":\"localhost\",\"action\":\"%s\"}";

	private static final AtomicReference<String> reply = new AtomicReference<>();

	private static final List<String> received = new CopyOnWriteArrayList<>();

	private static final HttpServer siteverify = start();

	private final String clientIp = "ts-" + UUID.randomUUID();

	private static HttpServer start() {
		try {
			HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
			server.createContext("/siteverify", exchange -> {
				received.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
				String body = reply.get();
				if (body == null) { // simulate an outage
					exchange.sendResponseHeaders(502, -1);
				}
				else {
					byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
					exchange.getResponseHeaders().add("Content-Type", "application/json");
					exchange.sendResponseHeaders(200, bytes.length);
					exchange.getResponseBody().write(bytes);
				}
				exchange.close();
			});
			server.start();
			return server;
		}
		catch (IOException ex) {
			throw new IllegalStateException(ex);
		}
	}

	@DynamicPropertySource
	static void turnstile(DynamicPropertyRegistry registry) {
		registry.add("app.turnstile.site-key", () -> "0x4test-site");
		registry.add("app.turnstile.secret", () -> "0x4test-secret");
		registry.add("app.turnstile.verify-url",
				() -> "http://127.0.0.1:" + siteverify.getAddress().getPort() + "/siteverify");
	}

	@AfterAll
	static void stop() {
		siteverify.stop(0);
	}

	@BeforeEach
	void clear() {
		received.clear();
		reply.set(null);
	}

	private ResultActions send(String path, String json) throws Exception {
		return mvc.perform(post(path).with(xsrf())
			.header("CF-Connecting-IP", clientIp)
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	@Test
	void givenTurnstileOn_whenAskingForConfig_thenSiteKeyIsServedButNeverTheSecret() throws Exception {
		String body = mvc.perform(get("/api/auth/turnstile"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.siteKey").value("0x4test-site"))
			.andExpect(header().string("Cache-Control", "max-age=60, private"))
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(body).doesNotContain("secret");
	}

	@Test
	void givenNoToken_whenLoggingIn_then400RequiredAndCloudflareIsNotCalled() throws Exception {
		send("/api/auth/login", "{\"email\":\"a@example.com\",\"password\":\"x\"}").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("turnstile_required"));
		assertThat(received).isEmpty();
	}

	@Test
	void givenGoodToken_whenLoggingInWithWrongPassword_thenTheNormalLoginAnswerAndIpIsForwarded() throws Exception {
		reply.set(OK.formatted("login"));
		send("/api/auth/login", "{\"email\":\"nobody@example.com\",\"password\":\"x\",\"turnstileToken\":\"tok\"}")
			.andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.error").value("invalid_credentials"));
		assertThat(received).singleElement().asString().contains("remoteip=" + clientIp, "response=tok");
	}

	@Test
	void givenRejectedTokens_whenLoggingInManyTimes_thenNeverRateLimitedBecauseNothingCounted() throws Exception {
		reply.set("{\"success\":false,\"error-codes\":[\"invalid-input-response\"]}");
		for (int i = 0; i < 25; i++) { // above the 20-per-IP failure limit
			send("/api/auth/login", "{\"email\":\"x@example.com\",\"password\":\"x\",\"turnstileToken\":\"bad\"}")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("turnstile_failed"));
		}
		reply.set(OK.formatted("login"));
		send("/api/auth/login", "{\"email\":\"x@example.com\",\"password\":\"x\",\"turnstileToken\":\"good\"}")
			.andExpect(status().isUnauthorized());
	}

	@Test
	void givenTokenMintedForLogin_whenRegistering_then400Failed() throws Exception {
		reply.set(OK.formatted("login"));
		send("/api/auth/register", "{\"email\":\"" + uniqueEmail()
				+ "\",\"password\":\"correct horse battery\",\"name\":\"A\",\"turnstileToken\":\"tok\"}")
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("turnstile_failed"));
	}

	@Test
	void givenGoodTokens_whenRegisteringForgettingAndResending_then202() throws Exception {
		String email = uniqueEmail();
		reply.set(OK.formatted("signup"));
		send("/api/auth/register", "{\"email\":\"" + email
				+ "\",\"password\":\"correct horse battery\",\"name\":\"A\",\"turnstileToken\":\"t1\"}")
			.andExpect(status().isAccepted());
		reply.set(OK.formatted("resend_verification"));
		send("/api/auth/verify/resend", "{\"email\":\"" + email + "\",\"turnstileToken\":\"t2\"}")
			.andExpect(status().isAccepted());
		reply.set(OK.formatted("forgot_password"));
		send("/api/auth/password/forgot", "{\"email\":\"" + email + "\",\"turnstileToken\":\"t3\"}")
			.andExpect(status().isAccepted());
		assertThat(received).hasSize(3);
	}

	@Test
	void givenNoToken_whenForgettingOrResending_then400() throws Exception {
		send("/api/auth/password/forgot", "{\"email\":\"a@example.com\"}").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("turnstile_required"));
		send("/api/auth/verify/resend", "{\"email\":\"a@example.com\"}").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("turnstile_required"));
	}

	@Test
	void givenCloudflareDown_whenSigningUp_then503FailClosedWithRetryAfter() throws Exception {
		reply.set(null);
		send("/api/auth/register", "{\"email\":\"" + uniqueEmail()
				+ "\",\"password\":\"correct horse battery\",\"name\":\"A\",\"turnstileToken\":\"tok\"}")
			.andExpect(status().isServiceUnavailable())
			.andExpect(header().string("Retry-After", "10"))
			.andExpect(jsonPath("$.error").value("turnstile_unavailable"));
	}

}
