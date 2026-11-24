package com.vinhnq.api.shared.security;

import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.error.JsonErrorWriter;
import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.oauth2.client.web.HttpSessionOAuth2AuthorizedClientRepository;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfTokenRepository;

/**
 * BFF security: Google code flow on the server; the browser only ever holds the SESSION cookie. Admin endpoints
 * need a signed-in user here and a specific {@code PERM_*} authority via {@code @PreAuthorize} on each method.
 */
@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
class SecurityConfig {

	private static final String[] PUBLIC_PATHS = { "/api/actuator/health", "/api/actuator/health/**",
			"/api/actuator/info", AuthPaths.LOGIN, AuthPaths.REGISTER, AuthPaths.VERIFY, AuthPaths.VERIFY_RESEND,
			AuthPaths.PASSWORD_FORGOT, AuthPaths.PASSWORD_RESET };

	private static final String[] PUBLIC_GET_PATHS = { "/api/invites/*", "/api/questions" };

	@Bean
	SecurityFilterChain securityFilterChain(HttpSecurity http, AuthenticationSuccessHandler loginSuccess,
			AccountLookup accounts, CsrfTokenRepository csrfTokens, AppProperties app) {
		http.authorizeHttpRequests(a -> a.dispatcherTypeMatchers(DispatcherType.ERROR)
			.permitAll()
			.requestMatchers(PUBLIC_PATHS)
			.permitAll()
			.requestMatchers(HttpMethod.GET, PUBLIC_GET_PATHS)
			.permitAll()
			.requestMatchers("/api/admin/**")
			.authenticated()
			.anyRequest()
			.authenticated())
			.csrf(c -> c.spa().csrfTokenRepository(csrfTokens))
			.addFilterAfter(new CsrfCookieFilter(), CsrfFilter.class)
			.addFilterBefore(new AccountStatusFilter(accounts), AuthorizationFilter.class)
			.oauth2Login(o -> o.loginPage(AuthPaths.LOGIN)
				.authorizationEndpoint(e -> e.baseUri(AuthPaths.AUTHORIZATION_BASE))
				.authorizedClientRepository(new HttpSessionOAuth2AuthorizedClientRepository())
				.redirectionEndpoint(e -> e.baseUri(AuthPaths.CALLBACK_BASE + "/*"))
				.successHandler(loginSuccess)
				.failureHandler((req, res, ex) -> res.sendRedirect(app.baseUrl() + "/?login=failed")))
			.logout(l -> l.logoutUrl(AuthPaths.LOGOUT)
				.logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
			.exceptionHandling(e -> e
				.authenticationEntryPoint(
						(req, res, ex) -> JsonErrorWriter.write(res, HttpStatus.UNAUTHORIZED, "unauthenticated"))
				.accessDeniedHandler((req, res, ex) -> JsonErrorWriter.write(res, HttpStatus.FORBIDDEN, "forbidden")))
			.requestCache(r -> r.disable());
		return http.build();
	}

	@Bean
	CsrfTokenRepository csrfTokenRepository(AppProperties app) {
		CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
		repository.setCookieCustomizer(c -> c.path("/").secure(app.cookieSecure()).sameSite("Lax"));
		return repository;
	}

}
