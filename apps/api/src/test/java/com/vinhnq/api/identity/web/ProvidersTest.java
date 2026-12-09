package com.vinhnq.api.identity.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.identity.application.GithubProperties;
import org.junit.jupiter.api.Test;

/** Without GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET the web is told not to show the GitHub button. */
class ProvidersTest {

	@Test
	void givenGithubEnvMissing_whenProviders_thenGithubOff() {
		var controller = new IdentityController(null, null, new GithubProperties("", "", null, null, null));

		assertThat(controller.providers()).isEqualTo(new IdentityController.Providers(true, false));
	}

	@Test
	void givenGithubEnvSet_whenProviders_thenGithubOn() {
		var controller = new IdentityController(null, null, new GithubProperties("id", "secret", null, null, null));

		assertThat(controller.providers().github()).isTrue();
	}

}
