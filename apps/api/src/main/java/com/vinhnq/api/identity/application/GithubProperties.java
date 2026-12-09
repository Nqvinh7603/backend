package com.vinhnq.api.identity.application;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * GitHub sign-in (app.github.*). On only when both credentials are set: deploying before the OAuth app exists creates no
 * {@code github} client registration, and the web shows no GitHub button ({@code GET /api/auth/providers}).
 * @param clientId GITHUB_CLIENT_ID
 * @param clientSecret GITHUB_CLIENT_SECRET; never leaves the API
 * @param webUrl https://github.com (authorize + token endpoints); tests point it elsewhere
 * @param apiUrl https://api.github.com ({@code /user}, {@code /user/emails}); tests point it elsewhere
 * @param timeout connect and read timeout of each GitHub API call
 */
@ConfigurationProperties("app.github")
public record GithubProperties(String clientId, String clientSecret, String webUrl, String apiUrl, Duration timeout) {

	public GithubProperties {
		clientId = clientId == null ? "" : clientId.strip();
		clientSecret = clientSecret == null ? "" : clientSecret.strip();
		webUrl = webUrl == null || webUrl.isBlank() ? "https://github.com" : webUrl.replaceAll("/+$", "");
		apiUrl = apiUrl == null || apiUrl.isBlank() ? "https://api.github.com" : apiUrl.replaceAll("/+$", "");
		timeout = timeout == null ? Duration.ofSeconds(5) : timeout;
	}

	public boolean enabled() {
		return !clientId.isEmpty() && !clientSecret.isEmpty();
	}

}
