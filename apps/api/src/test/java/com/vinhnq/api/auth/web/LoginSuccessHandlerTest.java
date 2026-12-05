package com.vinhnq.api.auth.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;

class LoginSuccessHandlerTest extends IntegrationTestSupport {

	@Autowired
	LoginSuccessHandler handler;

	@Test
	void givenGoogleLoginSucceeded_whenHandled_thenUpsertsUserAndNewAccountLandsOnWelcome_thenLaterOnSiteRoot()
			throws Exception {
		String sub = UUID.randomUUID().toString();
		var response = new MockHttpServletResponse();

		handler.onAuthenticationSuccess(new MockHttpServletRequest(), response,
				googleLogin(sub, "vinh@example.com", "Vinh", "https://example.com/v.png"));

		assertThat(response.getRedirectedUrl()).isEqualTo("http://localhost:3000/?welcome=1");
		var again = new MockHttpServletResponse();
		handler.onAuthenticationSuccess(new MockHttpServletRequest(), again,
				googleLogin(sub, "vinh@example.com", "Vinh", "https://example.com/v.png"));
		assertThat(again.getRedirectedUrl()).isEqualTo("http://localhost:3000/");
		AppUser user = users.requireBySub(sub);
		assertThat(user.email()).isEqualTo("vinh@example.com");
		assertThat(user.name()).isEqualTo("Vinh");
		assertThat(user.avatarUrl()).isEqualTo("https://example.com/v.png");
	}

	private static OAuth2AuthenticationToken googleLogin(String sub, String email, String name, String picture) {
		Instant now = Instant.now();
		OidcIdToken idToken = new OidcIdToken("id-token", now, now.plusSeconds(3600),
				Map.of("sub", sub, "email", email, "name", name, "picture", picture));
		var user = new DefaultOidcUser(AuthorityUtils.createAuthorityList("OIDC_USER"), idToken);
		return new OAuth2AuthenticationToken(user, user.getAuthorities(), "google");
	}

}
