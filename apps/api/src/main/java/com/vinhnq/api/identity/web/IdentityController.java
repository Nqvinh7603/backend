package com.vinhnq.api.identity.web;

import com.vinhnq.api.identity.application.GithubProperties;
import com.vinhnq.api.identity.application.Identities;
import com.vinhnq.api.identity.domain.LinkedIdentity;
import com.vinhnq.api.shared.domain.ForbiddenException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.AuthPaths;
import com.vinhnq.api.shared.security.Impersonation;
import com.vinhnq.api.shared.security.OAuth2Linking;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Kết nối GitHub" in the account settings, and which sign-in providers the login / signup pages offer. Starting a
 * link is a POST (CSRF-checked) by the signed-in member; the provider round trip is bound to them through the OAuth2
 * state ({@link OAuth2Linking}).
 */
@RestController
@Tag(name = "Identities", description = "Linked sign-in accounts (GitHub)")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class IdentityController {

	private final Identities identities;

	private final UserService users;

	private final GithubProperties github;

	/** Public: the GitHub button renders only when GitHub sign-in is configured. */
	@GetMapping(AuthPaths.PROVIDERS)
	Providers providers() {
		return new Providers(true, github.enabled());
	}

	@GetMapping("/api/me/identities")
	Connections connections(@AuthenticationPrincipal SessionUser principal) {
		AppUser user = users.requireById(principal.id());
		GithubBody linked = identities.github(user.id()).map(GithubBody::of).orElse(null);
		return new Connections(github.enabled(), linked, linked != null && identities.hasOtherSignIn(user));
	}

	/**
	 * Starts "Connect GitHub" for the signed-in member: the browser then opens {@code url}. Not while the owner acts as
	 * the member (a link would sign the owner in as them at the end).
	 */
	@PostMapping("/api/me/identities/github")
	LinkStart startGithubLink(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String locale, HttpServletRequest request) {
		if (!github.enabled()) {
			throw new NotFoundException("GitHub sign-in is not configured");
		}
		if (Impersonation.active()) {
			throw new ForbiddenException("Not while acting as a member");
		}
		return new LinkStart(
				OAuth2Linking.start(request, principal.id(), LinkedIdentity.GITHUB, "en".equalsIgnoreCase(locale)));
	}

	/** 409 when GitHub is the member's only way to sign in. */
	@DeleteMapping("/api/me/identities/github")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void unlinkGithub(@AuthenticationPrincipal SessionUser principal) {
		if (Impersonation.active()) {
			throw new ForbiddenException("Not while acting as a member");
		}
		identities.unlinkGithub(principal.id());
	}

	record Providers(boolean google, boolean github) {
	}

	/**
	 * @param available GitHub sign-in is configured (the box is hidden otherwise)
	 * @param canDisconnect the member still has Google or a verified password without GitHub
	 */
	record Connections(boolean available, GithubBody github, boolean canDisconnect) {
	}

	record GithubBody(String username, String avatarUrl, Instant linkedAt) {

		static GithubBody of(LinkedIdentity identity) {
			return new GithubBody(identity.username(), identity.avatarUrl(), identity.linkedAt());
		}

	}

	record LinkStart(String url) {
	}

}
