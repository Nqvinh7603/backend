package com.vinhnq.api.shared.config;

import java.time.Duration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.session.web.http.CookieSerializer;
import org.springframework.session.web.http.DefaultCookieSerializer;

/**
 * The SESSION cookie, declared explicitly so it is identical in every deployment mode. The 30-day sliding idle
 * timeout is enforced server-side ({@code spring.session.timeout}); Spring Session only rewrites the cookie when the
 * session id changes, so the cookie's max-age just has to outlive it.
 */
@Configuration(proxyBeanMethods = false)
class SessionCookieConfig {

	private static final Duration COOKIE_MAX_AGE = Duration.ofDays(400);

	@Bean
	CookieSerializer cookieSerializer(AppProperties app) {
		DefaultCookieSerializer serializer = new DefaultCookieSerializer();
		serializer.setCookieName("SESSION");
		serializer.setCookiePath("/");
		serializer.setUseHttpOnlyCookie(true);
		serializer.setUseSecureCookie(app.cookieSecure());
		serializer.setSameSite("Lax");
		serializer.setCookieMaxAge((int) COOKIE_MAX_AGE.toSeconds());
		return serializer;
	}

}
