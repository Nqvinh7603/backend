package com.vinhnq.api.identity.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.vinhnq.api.identity.domain.GithubProfile;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.client.http.OAuth2ErrorResponseErrorHandler;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

/** The emails API decides the email: only an address that is both primary and verified is ever kept. */
class GithubUserServiceTest {

	private static final String USER = """
			{"id":42,"login":"octocat","name":"The Octocat","avatar_url":"https://a.example/42","email":"public@example.com"}
			""";

	private final RestTemplate rest = rest();

	private final MockRestServiceServer server = MockRestServiceServer.bindTo(rest).build();

	private final GithubUserService service = new GithubUserService(
			new GithubProperties("id", "secret", "https://gh.test", "https://api.gh.test", null), rest);

	@Test
	void givenPrimaryVerifiedEmail_whenLoaded_thenProfileCarriesItAndNotThePublicEmail() {
		expectUser();
		expectEmails("""
				[{"email":"other@example.com","primary":false,"verified":true},
				 {"email":"Octo@Example.com","primary":true,"verified":true}]
				""");

		GithubProfile profile = GithubUserService.profileOf(service.loadUser(request()));

		assertThat(profile).isEqualTo(new GithubProfile("42", "octocat", "The Octocat", "https://a.example/42",
				"octo@example.com"));
		server.verify();
	}

	@Test
	void givenPrimaryEmailUnverified_whenLoaded_thenNoEmailEvenIfAnotherIsVerified() {
		expectUser();
		expectEmails("""
				[{"email":"other@example.com","primary":false,"verified":true},
				 {"email":"octo@example.com","primary":true,"verified":false}]
				""");

		assertThat(GithubUserService.profileOf(service.loadUser(request())).verifiedEmail()).isNull();
	}

	@Test
	void givenEmailsApiRefuses_whenLoaded_thenNoEmailAndNoFailure() {
		expectUser();
		server.expect(requestTo("https://api.gh.test/user/emails")).andRespond(withStatus(HttpStatus.FORBIDDEN));

		assertThat(GithubUserService.profileOf(service.loadUser(request())).verifiedEmail()).isNull();
	}

	private void expectUser() {
		server.expect(requestTo("https://api.gh.test/user"))
			.andRespond(withSuccess(USER, MediaType.APPLICATION_JSON));
	}

	private void expectEmails(String body) {
		server.expect(requestTo("https://api.gh.test/user/emails"))
			.andExpect(header("Authorization", "Bearer token-1"))
			.andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
	}

	private static OAuth2UserRequest request() {
		ClientRegistration registration = ClientRegistration.withRegistrationId("github")
			.clientId("id")
			.clientSecret("secret")
			.authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
			.redirectUri("https://steelreed.com/api/auth/oauth2/code/github")
			.authorizationUri("https://gh.test/login/oauth/authorize")
			.tokenUri("https://gh.test/login/oauth/access_token")
			.userInfoUri("https://api.gh.test/user")
			.userNameAttributeName("id")
			.build();
		Instant now = Instant.now();
		return new OAuth2UserRequest(registration,
				new OAuth2AccessToken(OAuth2AccessToken.TokenType.BEARER, "token-1", now, now.plusSeconds(60)));
	}

	private static RestTemplate rest() {
		RestTemplate rest = new RestTemplate();
		rest.setErrorHandler(new OAuth2ErrorResponseErrorHandler());
		return rest;
	}

}
