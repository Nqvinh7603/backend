package com.vinhnq.api;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oidcLogin;

import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import com.vinhnq.api.user.domain.Role;
import com.vinhnq.api.user.domain.UserStatus;
import jakarta.servlet.http.Cookie;
import java.util.Arrays;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** Full app + real Postgres (Testcontainers) + MockMvc through the real filter chain (security, session). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfiguration.class)
public abstract class IntegrationTestSupport {

	@Autowired
	protected MockMvc mvc;

	@Autowired
	protected UserService users;

	@Autowired
	protected JdbcTemplate jdbc;

	/** signup_mode is global state; every test starts from the default. */
	@AfterEach
	void resetSignupMode() {
		setSignupMode(SignupMode.OPEN);
	}

	/** Each test gets its own user so tests never share rows. */
	protected AppUser existingUser() {
		return users.upsert(google(UUID.randomUUID() + "@example.com"));
	}

	protected AppUser existingUser(Role role) {
		AppUser user = existingUser();
		setRole(user.id(), role);
		return users.requireBySub(user.googleSub());
	}

	protected void setRole(long userId, Role role) {
		jdbc.update("update app_user set role = ? where id = ?", role.name(), userId);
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

	protected static RequestPostProcessor signedInAs(AppUser user) {
		return signedInAsSub(user.googleSub());
	}

	protected static RequestPostProcessor signedInAsSub(String sub) {
		return oidcLogin().idToken(token -> token.subject(sub));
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
