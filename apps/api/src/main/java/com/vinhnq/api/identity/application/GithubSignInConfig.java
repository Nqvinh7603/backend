package com.vinhnq.api.identity.application;

import com.vinhnq.api.identity.domain.LinkedIdentity;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.security.AuthPaths;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.security.oauth2.client.autoconfigure.OAuth2ClientProperties;
import org.springframework.boot.security.oauth2.client.autoconfigure.OAuth2ClientPropertiesMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.core.user.OAuth2User;

/**
 * Client registrations: the ones of {@code spring.security.oauth2.client.*} (Google), plus {@code github} built from
 * {@link GithubProperties} only when its credentials are set. Replaces Boot's repository bean (same registrations
 * otherwise): Boot would refuse a registration with an empty client id at startup.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(OAuth2ClientProperties.class)
class GithubSignInConfig {

	@Bean
	ClientRegistrationRepository clientRegistrationRepository(OAuth2ClientProperties properties,
			GithubProperties github, AppProperties app) {
		List<ClientRegistration> registrations = new ArrayList<>(
				new OAuth2ClientPropertiesMapper(properties).asClientRegistrations().values());
		github(github, app).ifPresent(registrations::add);
		return new InMemoryClientRegistrationRepository(registrations);
	}

	@Bean
	OAuth2UserService<OAuth2UserRequest, OAuth2User> oauth2UserService(GithubProperties github) {
		return new GithubUserService(github);
	}

	/** The {@code github} registration, or empty while GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET are not both set. */
	static Optional<ClientRegistration> github(GithubProperties github, AppProperties app) {
		if (!github.enabled()) {
			return Optional.empty();
		}
		return Optional.of(ClientRegistration.withRegistrationId(LinkedIdentity.GITHUB)
			.clientId(github.clientId())
			.clientSecret(github.clientSecret())
			.clientName("GitHub")
			.clientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_BASIC)
			.authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
			.redirectUri(app.baseUrl() + AuthPaths.CALLBACK_BASE + "/{registrationId}")
			.scope("read:user", "user:email")
			.authorizationUri(github.webUrl() + "/login/oauth/authorize")
			.tokenUri(github.webUrl() + "/login/oauth/access_token")
			.userInfoUri(github.apiUrl() + "/user")
			.userNameAttributeName("id")
			.build());
	}

}
