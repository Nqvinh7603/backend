package com.vinhnq.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;

import com.vinhnq.api.mail.application.OutboxDispatcher;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.shared.security.SessionAuthentication;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import com.vinhnq.api.user.domain.UserStatus;
import jakarta.servlet.http.Cookie;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.micrometer.metrics.test.autoconfigure.AutoConfigureMetrics;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * Full app + real Postgres (Testcontainers) + MockMvc through the real filter chain (security, session).
 * <p>
 * Tagged {@code integration} (inherited by every subclass): {@code ./mvnw test} skips these, {@code ./mvnw verify
 * -Pintegration} runs them too. Pull requests run the fast set, main runs everything before it deploys.
 */
@Tag("integration")
@SpringBootTest
@AutoConfigureMockMvc
@AutoConfigureMetrics
@ActiveProfiles("test")
@Import({ TestcontainersConfiguration.class, FakeMailConfiguration.class, FakeCdnConfiguration.class })
public abstract class IntegrationTestSupport {

	@Autowired
	protected MockMvc mvc;

	@Autowired
	protected UserService users;

	@Autowired
	protected JdbcTemplate jdbc;

	@Autowired
	protected FakeMailConfiguration.FakeMailSender mailbox;

	@Autowired
	protected OutboxDispatcher outbox;

	/** signup_mode is global state; every test starts from the default. */
	@AfterEach
	void resetSignupMode() {
		setSignupMode(SignupMode.OPEN);
	}

	/** Feature flags are global state too: back to the V56 seed after every test. */
	@AfterEach
	void resetFeatureFlags() {
		jdbc.update("update feature_flag set audience = case when key in ('review_pr', 'incident_labs', 'notebook', 'ai_interview', 'ask_otto', 'quiz_duel', 'aws_labs', 'pet_garden') then 'OWNER' else 'STAFF' end, "
				+ "note = '', updated_by = null");
		clearCaches();
	}

	/** Sets a flag's audience straight in the table (as another instance would) and drops the cached copy. */
	protected void setFlag(String key, String audience) {
		jdbc.update("update feature_flag set audience = ? where key = ?", audience, key);
		caches.getCache("feature-flags").clear();
	}

	/** Each test gets its own user so tests never share rows. */
	@Autowired
	private org.springframework.cache.CacheManager caches;

	/** Tests change prices straight in the DB, which the app never does: start every test with empty caches. */
	@org.junit.jupiter.api.BeforeEach
	protected void clearCaches() {
		caches.getCacheNames().forEach(name -> caches.getCache(name).clear());
	}

	protected AppUser existingUser() {
		return users.upsert(google(UUID.randomUUID() + "@example.com"));
	}

	protected AppUser existingUser(SystemRole role) {
		AppUser user = existingUser();
		setRole(user.id(), role);
		return users.requireBySub(user.googleSub());
	}

	protected void setRole(long userId, SystemRole role) {
		jdbc.update("update app_user set role_id = (select id from role where key = ?) where id = ?", role.key(), userId);
	}

	protected void setStatus(long userId, UserStatus status) {
		jdbc.update("update app_user set status = ? where id = ?", status.name(), userId);
	}

	/** A fresh Google identity with a verified email. */
	protected static GoogleProfile google(String email) {
		return new GoogleProfile(UUID.randomUUID().toString(), email, "Test User", "https://example.com/a.png", true);
	}

	protected static String uniqueEmail() {
		return "u" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
	}

	protected void setSignupMode(SignupMode mode) {
		jdbc.update("update app_setting set value = ? where key = 'signup_mode'", mode.name());
	}

	protected int auditRows(String action, String target) {
		Integer count = jdbc.queryForObject("select count(*) from audit_log where action = ? and target = ?",
				Integer.class, action, target);
		return count == null ? 0 : count;
	}

	/** A session for this user, as Google or password login leaves it (role is refreshed from the DB anyway). */
	protected static RequestPostProcessor signedInAs(AppUser user) {
		return signedInAsId(user.id());
	}

	protected static RequestPostProcessor signedInAsId(long userId) {
		return authentication(SessionAuthentication.of(userId, "MEMBER"));
	}

	/**
	 * Waits until every event handed between modules has been processed (Spring Modulith deletes a publication once its
	 * listener committed). Mail listeners run async after the commit, so a test reads the outbox only after this.
	 */
	protected void awaitEvents() {
		long deadline = System.nanoTime() + java.time.Duration.ofSeconds(10).toNanos();
		while (jdbc.queryForObject("select count(*) from event_publication where completion_date is null",
				Integer.class) > 0) {
			assertThat(System.nanoTime()).as("events still in flight after 10 s").isLessThan(deadline);
			Thread.onSpinWait();
			try {
				Thread.sleep(20);
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new IllegalStateException(e);
			}
		}
	}

	/** Sends everything due in the outbox (the scheduler is effectively off in tests). */
	protected void deliverMail() {
		awaitEvents();
		while (outbox.deliverDue() > 0) {
			// drain
		}
	}

	/** The last mail delivered to {@code recipient}, after draining the outbox. */
	protected FakeMailConfiguration.SentMail lastMailTo(String recipient) {
		deliverMail();
		List<FakeMailConfiguration.SentMail> mails = mailbox.sentTo(recipient);
		assertThat(mails).as("mails to " + recipient).isNotEmpty();
		return mails.getLast();
	}

	/** The token in the last link of the given form found in the mail's text. */
	protected static String tokenIn(FakeMailConfiguration.SentMail mail, String linkPrefix) {
		Matcher m = Pattern.compile(Pattern.quote(linkPrefix) + "([A-Za-z0-9_-]{43})").matcher(mail.text());
		assertThat(m.find()).as("link " + linkPrefix + " in mail").isTrue();
		return m.group(1);
	}

	/**
	 * What the browser does: echo the XSRF-TOKEN cookie in the X-XSRF-TOKEN header. Used instead of
	 * spring-security-test's csrf(), which swaps the CSRF repository of the shared context.
	 */
	protected static RequestPostProcessor xsrf() {
		return request -> {
			String token = UUID.randomUUID().toString();
			Cookie[] existing = request.getCookies() == null ? new Cookie[0] : request.getCookies();
			Cookie[] cookies = Arrays.copyOf(existing, existing.length + 1);
			cookies[existing.length] = new Cookie("XSRF-TOKEN", token);
			request.setCookies(cookies);
			request.addHeader("X-XSRF-TOKEN", token);
			return request;
		};
	}

}
