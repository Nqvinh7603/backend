package com.vinhnq.api.shared.security;

import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.config.InternalProperties;
import com.vinhnq.api.shared.config.ObservabilityProperties;
import com.vinhnq.api.shared.error.ProblemWriter;
import jakarta.servlet.DispatcherType;
import java.time.Duration;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authorization.AuthorityAuthorizationManager;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.client.web.HttpSessionOAuth2AuthorizedClientRepository;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.header.writers.DelegatingRequestMatcherHeaderWriter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * BFF security: Google code flow on the server; the browser only ever holds the SESSION cookie. Admin endpoints
 * need a signed-in user here and a specific {@code PERM_*} authority via {@code @PreAuthorize} on each method.
 * Every error from this layer is a ProblemDetail.
 */
@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
class SecurityConfig {

	private static final String[] PUBLIC_PATHS = { "/api/actuator/health", "/api/actuator/health/**",
			"/api/actuator/info", AuthPaths.LOGIN, AuthPaths.REGISTER, AuthPaths.VERIFY, AuthPaths.VERIFY_RESEND,
			AuthPaths.PASSWORD_FORGOT, AuthPaths.PASSWORD_RESET, "/api/bug-reports" };

	private static final String[] PUBLIC_GET_PATHS = { "/api/invites/*", "/api/questions", "/api/comments",
			"/api/comments/count", "/api/comments/*/replies", "/api/leaderboard", "/api/profiles/*", "/api/pro/plans", "/api/notebooks/catalog", "/api/banner", "/api/banners", "/api/site-owner", "/api/challenge/today", "/api/challenge/ranking",
			"/api/go/discord", "/api/presence/online", "/api/level-test/results/*", "/api/shares/*", "/api/level-test/enabled", "/api/features/launched", "/api/menu", "/api/duels/*", "/api/duels/*/result",
			// Courses: 404 while hidden; paid chapters and zips are refused inside (CourseService).
			"/api/courses/*", "/api/courses/*/chapters/*", "/api/courses/*/chapters/*/preview", "/api/courses/*/chapters/*/files/*", AuthPaths.TURNSTILE, AuthPaths.PROVIDERS };

	private static final String[] DOCS_PATHS = { "/api/docs", "/api/docs/**" };

	/** API responses never render HTML; Swagger UI (under /api/docs) needs scripts, so it is exempt. */
	private static final String API_CSP = "default-src 'none'; frame-ancestors 'none'";

	/**
	 * Unsubscribe links: the signed token is the credential, and mail apps POST without our CSRF cookie. The payment
	 * webhook is authenticated by its HMAC signature (and 404 unless enabled).
	 */
	private static final String[] TOKEN_PATHS = { "/api/newsletter/unsubscribe", "/api/newsletter/resubscribe",
			"/api/payments/webhook", "/api/payments/sepay" };

	/**
	 * Anonymous per-post read counter: the beacon changes no account state (a reader counts once per post and day), so
	 * it needs neither a session nor CSRF; GET serves the public totals.
	 */
	private static final String READ_COUNT_PATH = "/api/posts/reads";

	private static final String LANDING_BEACON_PATH = "/api/landings";

	/** Anonymous counter of the guest quick level test and the on-call game; changes no account state, so no session and no CSRF. */
	private static final String GUEST_FUNNEL_PATH = "/api/funnel/guest";

	/** Web app → API calls, authorized by the shared CONTENT_TOKEN (never by a session, so no CSRF). */
	private static final String INTERNAL_PATHS = "/api/internal/**";

	@Bean
	SecurityFilterChain securityFilterChain(HttpSecurity http, AuthenticationSuccessHandler loginSuccess,
			AccountLookup accounts, SessionImpersonation impersonations, ImpersonationAudit impersonationAudit,
			BearerTokenLookup bearerTokens, CsrfTokenRepository csrfTokens, ProblemWriter problems, AppProperties app,
			ObservabilityProperties observability, InternalProperties internal,
			ClientRegistrationRepository registrations, OAuth2UserService<OAuth2UserRequest, OAuth2User> oauthUsers) {
		http.authorizeHttpRequests(a -> a.dispatcherTypeMatchers(DispatcherType.ERROR, DispatcherType.ASYNC)
			.permitAll()
			.requestMatchers("/api/actuator/prometheus")
			.access(new MetricsAccess(observability))
			.requestMatchers(PUBLIC_PATHS)
			.permitAll()
			.requestMatchers(HttpMethod.GET, PUBLIC_GET_PATHS)
			.permitAll()
			.requestMatchers(TOKEN_PATHS)
			.permitAll()
			.requestMatchers(READ_COUNT_PATH, LANDING_BEACON_PATH, GUEST_FUNNEL_PATH)
			.permitAll()
			.requestMatchers(INTERNAL_PATHS)
			.access(new InternalAccess(internal))
			.requestMatchers(DOCS_PATHS)
			.access(observability.docsPublic() ? (auth, ctx) -> new AuthorizationDecision(true)
					: AuthorityAuthorizationManager.hasAnyRole("ADMIN", "OWNER"))
			.anyRequest()
			.authenticated())
			.cors(Customizer.withDefaults())
			.csrf(c -> c.spa().csrfTokenRepository(csrfTokens).ignoringRequestMatchers(TOKEN_PATHS).ignoringRequestMatchers(INTERNAL_PATHS)
				.ignoringRequestMatchers(READ_COUNT_PATH, LANDING_BEACON_PATH, GUEST_FUNNEL_PATH)
				// IDE plugins: a bearer header is not sent by browsers on their own, so it cannot be forged cross-site.
				.ignoringRequestMatchers(BearerTokenFilter::isBearerRequest))
			.addFilterBefore(new BearerTokenFilter(bearerTokens, problems), CsrfFilter.class)
			.addFilterAfter(new CsrfCookieFilter(), CsrfFilter.class)
			.addFilterBefore(new AccountStatusFilter(accounts, impersonations, impersonationAudit, problems), AuthorizationFilter.class)
			.headers(h -> securityHeaders(h, app))
			.oauth2Login(o -> o.loginPage(AuthPaths.LOGIN)
				.authorizationEndpoint(e -> e.baseUri(AuthPaths.AUTHORIZATION_BASE)
					.authorizationRequestResolver(OAuth2Linking.resolver(registrations))
					.authorizationRequestRepository(OAuth2Linking.requests()))
				.authorizedClientRepository(new HttpSessionOAuth2AuthorizedClientRepository())
				.redirectionEndpoint(e -> e.baseUri(AuthPaths.CALLBACK_BASE + "/*"))
				// Google is OIDC (its own user service); this one loads GitHub (verified email via the emails API).
				.userInfoEndpoint(u -> u.userService(oauthUsers))
				.successHandler(loginSuccess)
				// A cancelled "Connect GitHub" goes back to the settings, still signed in; a failed sign-in to the login page.
				.failureHandler((req, res, ex) -> res.sendRedirect(app.baseUrl()
						+ (OAuth2Linking.linkUserId(req) != null ? OAuth2Linking.settingsPath(req, "failed") : "/?login=failed"))))
			.logout(l -> l.logoutUrl(AuthPaths.LOGOUT)
				.logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
			.exceptionHandling(e -> e
				.authenticationEntryPoint((req, res, ex) -> problems.write(req, res, HttpStatus.UNAUTHORIZED,
						"unauthenticated", "Sign in required"))
				.accessDeniedHandler((req, res, ex) -> problems.write(req, res, HttpStatus.FORBIDDEN, "forbidden",
						"You do not have permission to do this")))
			.requestCache(r -> r.disable());
		return http.build();
	}

	private static void securityHeaders(HeadersConfigurer<HttpSecurity> headers, AppProperties app) {
		RequestMatcher notDocs = request -> !request.getRequestURI().startsWith("/api/docs");
		headers.frameOptions(HeadersConfigurer.FrameOptionsConfig::deny)
			.referrerPolicy(r -> r.policy(ReferrerPolicy.NO_REFERRER))
			.httpStrictTransportSecurity(hsts -> hsts.requestMatcher(request -> app.cookieSecure())
				.maxAgeInSeconds(Duration.ofDays(365).toSeconds())
				.includeSubDomains(false))
			.addHeaderWriter(new DelegatingRequestMatcherHeaderWriter(notDocs,
					new StaticHeadersWriter("Content-Security-Policy", API_CSP)))
			.addHeaderWriter(new StaticHeadersWriter("Permissions-Policy", "camera=(), microphone=(), geolocation=()"));
	}

	/** Same-origin in production; cross-origin calls are only allowed from APP_BASE_URL. */
	@Bean
	CorsConfigurationSource corsConfigurationSource(AppProperties app) {
		CorsConfiguration cors = new CorsConfiguration();
		cors.setAllowedOrigins(List.of(app.baseUrl()));
		cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
		cors.setAllowedHeaders(List.of("Content-Type", "X-XSRF-TOKEN", "X-Request-Id", "Accept-Language"));
		cors.setExposedHeaders(List.of("X-Request-Id"));
		cors.setAllowCredentials(true);
		cors.setMaxAge(Duration.ofHours(1));
		UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
		source.registerCorsConfiguration("/api/**", cors);
		return source;
	}

	@Bean
	CsrfTokenRepository csrfTokenRepository(AppProperties app) {
		CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
		repository.setCookieCustomizer(c -> c.path("/").secure(app.cookieSecure()).sameSite("Lax"));
		return CacheablePublicReads.withoutCookieOnCacheableReads(repository);
	}

}
