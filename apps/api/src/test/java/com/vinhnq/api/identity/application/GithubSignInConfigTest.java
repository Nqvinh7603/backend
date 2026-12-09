package com.vinhnq.api.identity.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.shared.config.AppProperties;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.boot.security.oauth2.client.autoconfigure.OAuth2ClientProperties;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;

class GithubSignInConfigTest {

	private static final AppProperties APP = new AppProperties("https://steelreed.com", true, List.of());

	@Test
	void givenNoGithubEnv_whenRegistrationsBuilt_thenNoGithubRegistrationButGoogleStays() {
		ClientRegistrationRepository repository = repository(new GithubProperties(null, null, null, null, null));

		assertThat(repository.findByRegistrationId("github")).isNull();
		assertThat(repository.findByRegistrationId("google")).isNotNull();
	}

	@Test
	void givenOnlyOneOfIdOrSecret_whenRegistrationsBuilt_thenStillNoGithub() {
		assertThat(GithubSignInConfig.github(new GithubProperties("id", " ", null, null, null), APP)).isEmpty();
		assertThat(GithubSignInConfig.github(new GithubProperties("", "secret", null, null, null), APP)).isEmpty();
	}

	@Test
	void givenGithubEnv_whenRegistrationsBuilt_thenGithubWithProductionCallbackScopesAndEndpoints() {
		var github = repository(new GithubProperties("cid", "csecret", null, null, null))
			.findByRegistrationId("github");

		assertThat(github.getRedirectUri()).isEqualTo("https://steelreed.com/api/auth/oauth2/code/{registrationId}");
		assertThat(github.getScopes()).containsExactlyInAnyOrder("read:user", "user:email");
		assertThat(github.getProviderDetails().getAuthorizationUri())
			.isEqualTo("https://github.com/login/oauth/authorize");
		assertThat(github.getProviderDetails().getTokenUri()).isEqualTo("https://github.com/login/oauth/access_token");
		assertThat(github.getProviderDetails().getUserInfoEndpoint().getUri()).isEqualTo("https://api.github.com/user");
		assertThat(github.getProviderDetails().getUserInfoEndpoint().getUserNameAttributeName()).isEqualTo("id");
	}

	private static ClientRegistrationRepository repository(GithubProperties github) {
		OAuth2ClientProperties properties = new OAuth2ClientProperties();
		OAuth2ClientProperties.Registration google = new OAuth2ClientProperties.Registration();
		google.setClientId("gid");
		google.setClientSecret("gsecret");
		google.setScope(java.util.Set.of("openid", "profile", "email"));
		properties.getRegistration().put("google", google);
		return new GithubSignInConfig().clientRegistrationRepository(properties, github, APP);
	}

}
