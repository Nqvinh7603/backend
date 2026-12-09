package com.vinhnq.api.identity.application;

import com.vinhnq.api.identity.domain.GithubProfile;
import com.vinhnq.api.identity.domain.LinkedIdentity;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.oauth2.client.http.OAuth2ErrorResponseErrorHandler;
import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.core.OAuth2AuthorizationException;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

/**
 * Loads the user of a non-OIDC OAuth2 login (Google is OIDC and has its own service). For GitHub: {@code GET /user}
 * (id, login, name, avatar), then {@code GET /user/emails} for the one address that is both {@code primary} and
 * {@code verified}. The public {@code email} of {@code /user} is dropped: GitHub does not say it is verified. When the
 * emails call fails or there is no verified primary address, the profile simply has no email, which only allows
 * signing in to an already linked account.
 */
@Slf4j
public class GithubUserService implements OAuth2UserService<OAuth2UserRequest, OAuth2User> {

	/** Attribute of the loaded user carrying the primary verified email (absent when there is none). */
	public static final String VERIFIED_EMAIL = "sr_verified_email";

	private static final ParameterizedTypeReference<List<GithubEmail>> EMAILS = new ParameterizedTypeReference<>() {
	};

	private final DefaultOAuth2UserService users = new DefaultOAuth2UserService();

	private final RestTemplate rest;

	private final String emailsUrl;

	GithubUserService(GithubProperties properties) {
		this(properties, restTemplate(properties.timeout()));
	}

	/** Tests bind a MockRestServiceServer to {@code rest}. */
	GithubUserService(GithubProperties properties, RestTemplate rest) {
		this.rest = rest;
		this.emailsUrl = properties.apiUrl() + "/user/emails";
		users.setRestOperations(rest);
	}

	@Override
	public OAuth2User loadUser(OAuth2UserRequest request) {
		OAuth2User user = users.loadUser(request);
		if (!LinkedIdentity.GITHUB.equals(request.getClientRegistration().getRegistrationId())) {
			return user;
		}
		Map<String, Object> attributes = new HashMap<>(user.getAttributes());
		attributes.remove("email");
		String email = primaryVerifiedEmail(request.getAccessToken().getTokenValue());
		if (email != null) {
			attributes.put(VERIFIED_EMAIL, email);
		}
		return new DefaultOAuth2User(user.getAuthorities(), attributes, "id");
	}

	/** The GitHub user of a completed login, as our profile. */
	public static GithubProfile profileOf(OAuth2User github) {
		Object id = github.getAttribute("id");
		Object login = github.getAttribute("login");
		return new GithubProfile(String.valueOf(id), String.valueOf(login), github.getAttribute("name"),
				github.getAttribute("avatar_url"), github.getAttribute(VERIFIED_EMAIL));
	}

	private String primaryVerifiedEmail(String accessToken) {
		HttpHeaders headers = new HttpHeaders();
		headers.setBearerAuth(accessToken);
		headers.set(HttpHeaders.ACCEPT, "application/vnd.github+json");
		headers.set("X-GitHub-Api-Version", "2022-11-28");
		try {
			List<GithubEmail> emails = rest.exchange(emailsUrl, HttpMethod.GET, new HttpEntity<>(headers), EMAILS)
				.getBody();
			return emails == null ? null
					: emails.stream()
						.filter(e -> e.primary() && e.verified() && e.email() != null)
						.map(GithubEmail::email)
						.findFirst()
						.orElse(null);
		}
		catch (RestClientException | OAuth2AuthorizationException ex) {
			log.warn("GitHub /user/emails failed; continuing without a verified email", ex);
			return null;
		}
	}

	private static RestTemplate restTemplate(Duration timeout) {
		SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
		factory.setConnectTimeout(timeout);
		factory.setReadTimeout(timeout);
		RestTemplate rest = new RestTemplate(factory);
		rest.setErrorHandler(new OAuth2ErrorResponseErrorHandler());
		return rest;
	}

	record GithubEmail(String email, boolean primary, boolean verified) {
	}

}
