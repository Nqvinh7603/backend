package com.vinhnq.api.identity.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.identity.application.Identities;
import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.shared.security.SessionAuthentication;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * GitHub sign-in and "Connect GitHub" end to end through the real filter chain (authorization redirect, state check,
 * token exchange, /user, /user/emails, success handler, Spring Session in Postgres), against a local stand-in for
 * github.com and api.github.com.
 */
class GithubSignInTest extends IntegrationTestSupport {

	private static final String SITE = "http://localhost:3000";

	private static volatile String userJson;

	private static volatile String emailsJson;

	private static volatile int emailsStatus = 200;

	private static final HttpServer github = start();

	@Autowired
	JdbcIndexedSessionRepository sessions;

	@Autowired
	Identities identities;

	@DynamicPropertySource
	static void githubUrls(DynamicPropertyRegistry registry) {
		String base = "http://127.0.0.1:" + github.getAddress().getPort();
		registry.add("app.github.web-url", () -> base);
		registry.add("app.github.api-url", () -> base);
	}

	@AfterAll
	static void stop() {
		github.stop(0);
	}

	// ---- sign in -------------------------------------------------------------------------------------------------

	@Test
	void givenNewGithubAccountWithVerifiedPrimaryEmail_whenSignIn_thenCreatesVerifiedMemberLinkedAndWelcomes()
			throws Exception {
		String id = githubId();
		String email = uniqueEmail();
		githubSays(id, "octo-" + id, "public-" + email, primary(email, true));
		Browser browser = new Browser();

		String landing = browser.githubLogin("/api/auth/oauth2/authorization/github");

		assertThat(landing).isEqualTo(SITE + "/?welcome=1");
		AppUser user = users.findByEmail(email).orElseThrow();
		assertThat(user.hasGoogle()).isFalse();
		assertThat(user.hasPassword()).isFalse();
		assertThat(user.name()).isEqualTo("Octo Cat");
		assertThat(identities.githubUsername(user.id())).contains("octo-" + id);
		assertThat(identities.emailVerified(user)).isTrue();
		assertThat(users.findByEmail("public-" + email)).as("the unverified public email is never used").isEmpty();
		assertThat(browser.perform(get("/api/me")).getResponse().getContentAsString()).contains("\"id\":" + user.id());
		// A first GitHub sign-in goes through the mandatory onboarding flow like any new account.
		assertThat(browser.perform(get("/api/auth/session")).getResponse().getContentAsString())
			.contains("\"onboarding\":true");
	}

	@Test
	void givenLinkedGithubAccount_whenSignInAgain_thenSignsInSameMemberAndRefreshesUsername() throws Exception {
		String id = githubId();
		String email = uniqueEmail();
		githubSays(id, "before-" + id, null, primary(email, true));
		new Browser().githubLogin("/api/auth/oauth2/authorization/github");
		long userId = users.findByEmail(email).orElseThrow().id();

		// Renamed on GitHub, and the primary email is no longer even verified: the id alone signs in.
		githubSays(id, "after-" + id, null, primary(uniqueEmail(), false));
		Browser browser = new Browser();
		String landing = browser.githubLogin("/api/auth/login?provider=github");

		assertThat(landing).isEqualTo(SITE + "/");
		assertThat(identities.githubUsername(userId)).contains("after-" + id);
		assertThat(browser.perform(get("/api/me")).getResponse().getContentAsString()).contains("\"id\":" + userId);
	}

	@Test
	void givenGoogleMemberWithSameVerifiedEmail_whenGithubSignIn_thenLinksAutomaticallyAndSignsThemIn()
			throws Exception {
		AppUser google = existingUser();
		String id = githubId();
		githubSays(id, "linker-" + id, null, primary(google.email(), true));
		Browser browser = new Browser();

		String landing = browser.githubLogin("/api/auth/oauth2/authorization/github");

		assertThat(landing).isEqualTo(SITE + "/");
		assertThat(identities.githubUsername(google.id())).contains("linker-" + id);
		assertThat(auditRows(Identities.AUDIT_LINK, "user:" + google.id())).isEqualTo(1);
		assertThat(browser.perform(get("/api/me")).getResponse().getContentAsString())
			.contains("\"id\":" + google.id());
	}

	@Test
	void givenGithubPrimaryEmailUnverified_whenSignIn_thenRefusedAndNoAccountCreatedOrLinked() throws Exception {
		AppUser google = existingUser();
		String id = githubId();
		githubSays(id, "unverified-" + id, google.email(), primary(google.email(), false));

		String landing = new Browser().githubLogin("/api/auth/oauth2/authorization/github");

		assertThat(landing).isEqualTo(SITE + "/?login=github_unverified");
		assertThat(identities.github(google.id())).isEmpty();
		assertThat(identities.userIdForGithub(id)).isEmpty();
	}

	@Test
	void givenEmailsApiFails_whenNewGithubSignIn_thenTreatedAsUnverified() throws Exception {
		String id = githubId();
		githubSays(id, "noscope-" + id, uniqueEmail(), "[]");
		emailsStatus = 403;
		try {
			assertThat(new Browser().githubLogin("/api/auth/oauth2/authorization/github"))
				.isEqualTo(SITE + "/?login=github_unverified");
		}
		finally {
			emailsStatus = 200;
		}
		assertThat(identities.userIdForGithub(id)).isEmpty();
	}

	@Test
	void givenAccountWhoseEmailIsNotVerifiedOnOurSide_whenGithubSignIn_thenLinkRequiredNotLinked() throws Exception {
		String email = uniqueEmail();
		AppUser unverified = users.createPasswordUser(email, "Pw", "vi", false);
		String id = githubId();
		githubSays(id, "squatter-" + id, null, primary(email, true));

		String landing = new Browser().githubLogin("/api/auth/oauth2/authorization/github");

		assertThat(landing).isEqualTo(SITE + "/?login=github_link_required");
		assertThat(identities.github(unverified.id())).isEmpty();
	}

	@Test
	void givenMemberAlreadyLinkedToAnotherGithub_whenSignInWithSecondGithubSameEmail_thenLinkRequired()
			throws Exception {
		AppUser google = existingUser();
		githubSays(githubId(), "first", null, primary(google.email(), true));
		new Browser().githubLogin("/api/auth/oauth2/authorization/github");
		String second = githubId();
		githubSays(second, "second", null, primary(google.email(), true));

		assertThat(new Browser().githubLogin("/api/auth/oauth2/authorization/github"))
			.isEqualTo(SITE + "/?login=github_link_required");
		assertThat(identities.githubUsername(google.id())).contains("first");
		assertThat(identities.userIdForGithub(second)).isEmpty();
	}

	@Test
	void givenDisabledLinkedMember_whenGithubSignIn_thenRejected() throws Exception {
		String id = githubId();
		String email = uniqueEmail();
		githubSays(id, "gone-" + id, null, primary(email, true));
		new Browser().githubLogin("/api/auth/oauth2/authorization/github");
		setStatus(users.findByEmail(email).orElseThrow().id(), UserStatus.DISABLED);

		assertThat(new Browser().githubLogin("/api/auth/oauth2/authorization/github"))
			.isEqualTo(SITE + "/?login=disabled");
	}

	@Test
	void givenInviteOnly_whenNewGithubAccount_thenInviteRequired() throws Exception {
		setSignupMode(SignupMode.INVITE_ONLY);
		String email = uniqueEmail();
		githubSays(githubId(), "nobody", null, primary(email, true));

		assertThat(new Browser().githubLogin("/api/auth/oauth2/authorization/github"))
			.isEqualTo(SITE + "/?login=invite_required");
		assertThat(users.findByEmail(email)).isEmpty();
	}

	@Test
	void givenUnknownProvider_whenLogin_then404() throws Exception {
		assertThat(new Browser().perform(get("/api/auth/login").param("provider", "gitlab")).getResponse().getStatus())
			.isEqualTo(404);
	}

	// ---- connect from the settings --------------------------------------------------------------------------------

	@Test
	void givenSignedInMember_whenConnectGithub_thenLinkedToThatMemberWhoStaysSignedIn() throws Exception {
		AppUser member = existingUser();
		Browser browser = signedIn(member);
		String id = githubId();
		// Another verified email on GitHub: linking from the settings does not need the same address.
		githubSays(id, "settings-" + id, null, primary(uniqueEmail(), true));

		String landing = browser.githubLogin(browser.startLink(null));

		assertThat(landing).isEqualTo(SITE + "/me/?connect=linked#connections");
		assertThat(identities.githubUsername(member.id())).contains("settings-" + id);
		assertThat(identities.github(member.id()).orElseThrow().emailVerified()).isFalse();
		assertThat(browser.perform(get("/api/me")).getResponse().getContentAsString())
			.contains("\"id\":" + member.id());
		assertThat(browser.perform(get("/api/me/identities")).getResponse().getContentAsString())
			.contains("\"username\":\"settings-" + id + "\"")
			.contains("\"canDisconnect\":true");
	}

	@Test
	void givenEnglishSettings_whenConnectGithub_thenBackOnEnglishSettings() throws Exception {
		Browser browser = signedIn(existingUser());
		githubSays(githubId(), "en-user", null, "[]");

		assertThat(browser.githubLogin(browser.startLink("en"))).isEqualTo(SITE + "/en/me/?connect=linked#connections");
	}

	@Test
	void givenStartWithoutCsrfToken_whenConnectGithub_then403() throws Exception {
		Browser browser = signedIn(existingUser());

		assertThat(browser.perform(post("/api/me/identities/github")).getResponse().getStatus()).isEqualTo(403);
	}

	@Test
	void givenForgedOrForeignLinkNonce_whenOpenAuthorization_thenNoRedirectToGithub() throws Exception {
		AppUser victim = existingUser();
		Browser attacker = signedIn(existingUser());
		String attackerUrl = attacker.startLink(null);

		// The victim's browser is sent the attacker's link URL: the nonce is not in the victim's session.
		Browser victimBrowser = signedIn(victim);
		MvcResult foreign = victimBrowser.perform(get(attackerUrl));
		assertThat(foreign.getResponse().getHeader("Location")).isNull();
		MvcResult forged = victimBrowser.perform(get("/api/auth/oauth2/authorization/github").param("link", "forged"));
		assertThat(forged.getResponse().getHeader("Location")).isNull();

		// Single use: after a successful redirect the same nonce cannot start another link.
		githubSays(githubId(), "once", null, "[]");
		assertThat(attacker.perform(get(attackerUrl)).getResponse().getHeader("Location")).startsWith(githubBase());
		assertThat(attacker.perform(get(attackerUrl)).getResponse().getHeader("Location")).isNull();
	}

	@Test
	void givenGithubLinkedToAnotherMember_whenConnect_thenRefusedAndStaysWithFirstMember() throws Exception {
		String id = githubId();
		String email = uniqueEmail();
		githubSays(id, "owned-" + id, null, primary(email, true));
		new Browser().githubLogin("/api/auth/oauth2/authorization/github");
		long ownerId = users.findByEmail(email).orElseThrow().id();
		AppUser other = existingUser();
		Browser browser = signedIn(other);

		assertThat(browser.githubLogin(browser.startLink(null))).isEqualTo(SITE + "/me/?connect=taken#connections");
		assertThat(identities.userIdForGithub(id)).contains(ownerId);
		assertThat(identities.github(other.id())).isEmpty();
		assertThat(browser.perform(get("/api/me")).getResponse().getContentAsString())
			.as("still signed in as themselves")
			.contains("\"id\":" + other.id());
	}

	@Test
	void givenMemberWithGithub_whenConnectAnotherGithub_thenAlreadyLinked() throws Exception {
		AppUser member = existingUser();
		Browser browser = signedIn(member);
		githubSays(githubId(), "one", null, "[]");
		browser.githubLogin(browser.startLink(null));
		String second = githubId();
		githubSays(second, "two", null, "[]");

		assertThat(browser.githubLogin(browser.startLink(null))).isEqualTo(SITE + "/me/?connect=already#connections");
		assertThat(identities.githubUsername(member.id())).contains("one");
		assertThat(identities.userIdForGithub(second)).isEmpty();
	}

	// ---- disconnect -----------------------------------------------------------------------------------------------

	@Test
	void givenGoogleMemberWithGithub_whenDisconnect_then204AndUnlinkedAndAudited() throws Exception {
		AppUser member = existingUser();
		Browser browser = signedIn(member);
		githubSays(githubId(), "bye", null, "[]");
		browser.githubLogin(browser.startLink(null));

		assertThat(browser.perform(delete("/api/me/identities/github").with(xsrf())).getResponse().getStatus())
			.isEqualTo(204);
		assertThat(identities.github(member.id())).isEmpty();
		assertThat(auditRows(Identities.AUDIT_UNLINK, "user:" + member.id())).isEqualTo(1);
		assertThat(browser.perform(delete("/api/me/identities/github").with(xsrf())).getResponse().getStatus())
			.as("nothing left to disconnect")
			.isEqualTo(404);
	}

	@Test
	void givenGithubIsTheOnlyWayIn_whenDisconnect_then409AndStillLinked() throws Exception {
		String id = githubId();
		String email = uniqueEmail();
		githubSays(id, "only-" + id, null, primary(email, true));
		Browser browser = new Browser();
		browser.githubLogin("/api/auth/oauth2/authorization/github");
		long userId = users.findByEmail(email).orElseThrow().id();

		assertThat(browser.perform(get("/api/me/identities")).getResponse().getContentAsString())
			.contains("\"canDisconnect\":false");
		assertThat(browser.perform(delete("/api/me/identities/github").with(xsrf())).getResponse().getStatus())
			.isEqualTo(409);
		assertThat(identities.githubUsername(userId)).contains("only-" + id);
	}

	@Test
	void givenUnverifiedPasswordOnly_whenDisconnect_then409() throws Exception {
		String email = uniqueEmail();
		AppUser member = users.createPasswordUser(email, "Pw", "vi", false);
		jdbc.update("insert into password_credential (user_id, password_hash) values (?, 'x')", member.id());
		Browser browser = signedIn(member);
		githubSays(githubId(), "pw", null, "[]");
		browser.githubLogin(browser.startLink(null));

		assertThat(browser.perform(delete("/api/me/identities/github").with(xsrf())).getResponse().getStatus())
			.isEqualTo(409);
		jdbc.update("update password_credential set verified_at = now() where user_id = ?", member.id());
		assertThat(browser.perform(delete("/api/me/identities/github").with(xsrf())).getResponse().getStatus())
			.isEqualTo(204);
	}

	@Test
	void givenAnonymous_whenProviders_thenGithubOn() throws Exception {
		assertThat(new Browser().perform(get("/api/auth/providers")).getResponse().getContentAsString())
			.isEqualTo("{\"google\":true,\"github\":true}");
	}

	// ---- helpers --------------------------------------------------------------------------------------------------

	/** A browser with a cookie jar for SESSION, as the real one keeps it between the redirects. */
	private final class Browser {

		private String session;

		MvcResult perform(MockHttpServletRequestBuilder request) throws Exception {
			if (session != null) {
				request.cookie(new Cookie("SESSION", session));
			}
			MvcResult result = mvc.perform(request).andReturn();
			for (String header : result.getResponse().getHeaders("Set-Cookie")) {
				if (header.startsWith("SESSION=")) {
					session = header.substring("SESSION=".length(), header.indexOf(';'));
				}
			}
			return result;
		}

		/** POST /api/me/identities/github (with CSRF): the URL to open. */
		String startLink(String locale) throws Exception {
			var request = post("/api/me/identities/github").with(xsrf());
			if (locale != null) {
				request.param("locale", locale);
			}
			MvcResult result = perform(request);
			assertThat(result.getResponse().getStatus()).isEqualTo(200);
			String body = result.getResponse().getContentAsString();
			return body.substring(body.indexOf("\"url\":\"") + 7, body.lastIndexOf('"'));
		}

		/** Follows the authorization redirect to (fake) GitHub and back; returns where the site sends the browser. */
		String githubLogin(String start) throws Exception {
			MvcResult started = perform(get(start));
			String location = started.getResponse().getHeader("Location");
			if (location != null && location.startsWith(SITE + "/api/auth/oauth2/authorization/")) {
				started = perform(get(URI.create(location).getRawPath()));
				location = started.getResponse().getHeader("Location");
			}
			assertThat(location).as("redirect to GitHub").startsWith(githubBase() + "/login/oauth/authorize");
			String query = URI.create(location).getRawQuery();
			assertThat(URLDecoder.decode(query, StandardCharsets.UTF_8))
				.contains("redirect_uri=" + SITE + "/api/auth/oauth2/code/github")
				.contains("scope=read:user user:email");
			String state = param(query, "state");
			MvcResult back = perform(get(SITE + "/api/auth/oauth2/code/github").param("code", "code-" + UUID.randomUUID())
				.param("state", state));
			return back.getResponse().getRedirectedUrl();
		}

	}

	/** A browser holding the JDBC session any completed login leaves behind. */
	private Browser signedIn(AppUser user) {
		Browser browser = new Browser();
		browser.session = Base64.getEncoder()
			.encodeToString(store(sessions, user).getBytes(StandardCharsets.UTF_8));
		return browser;
	}

	private static <S extends Session> String store(SessionRepository<S> repository, AppUser user) {
		S stored = repository.createSession();
		stored.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
				new SecurityContextImpl(SessionAuthentication.of(user.id(), user.role().key())));
		repository.save(stored);
		return stored.getId();
	}

	private static String param(String query, String name) {
		for (String pair : query.split("&")) {
			if (pair.startsWith(name + "=")) {
				return URLDecoder.decode(pair.substring(name.length() + 1), StandardCharsets.UTF_8);
			}
		}
		throw new AssertionError("no " + name + " in " + query);
	}

	private static String githubId() {
		return Long.toString(ThreadLocalRandom.current().nextLong(1, Long.MAX_VALUE / 2));
	}

	private static String primary(String email, boolean verified) {
		return "[{\"email\":\"secondary-" + UUID.randomUUID() + "@example.com\",\"primary\":false,\"verified\":true},"
				+ "{\"email\":\"" + email + "\",\"primary\":true,\"verified\":" + verified + ",\"visibility\":\"private\"}]";
	}

	private static void githubSays(String id, String login, String publicEmail, String emails) {
		userJson = "{\"id\":" + id + ",\"login\":\"" + login + "\",\"name\":\"Octo Cat\",\"avatar_url\":"
				+ "\"https://avatars.example.com/" + id + "\",\"email\":"
				+ Optional.ofNullable(publicEmail).map(e -> "\"" + e + "\"").orElse("null") + "}";
		emailsJson = emails;
	}

	private static String githubBase() {
		return "http://127.0.0.1:" + github.getAddress().getPort();
	}

	private static HttpServer start() {
		try {
			HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
			server.createContext("/login/oauth/access_token", exchange -> reply(exchange, 200,
					"{\"access_token\":\"gho_" + UUID.randomUUID() + "\",\"token_type\":\"bearer\","
							+ "\"scope\":\"read:user,user:email\"}"));
			server.createContext("/user/emails", exchange -> reply(exchange, emailsStatus,
					emailsStatus == 200 ? emailsJson : "{\"message\":\"Resource not accessible\"}"));
			server.createContext("/user", exchange -> reply(exchange, 200, userJson));
			server.start();
			return server;
		}
		catch (IOException ex) {
			throw new UncheckedIOException(ex);
		}
	}

	private static void reply(HttpExchange exchange, int status, String body) throws IOException {
		exchange.getRequestBody().readAllBytes();
		byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
		exchange.getResponseHeaders().add("Content-Type", "application/json");
		exchange.sendResponseHeaders(status, bytes.length);
		exchange.getResponseBody().write(bytes);
		exchange.close();
	}

}
