package com.vinhnq.api.auth.web;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.activation.application.WelcomeService;
import com.vinhnq.api.invite.domain.InviteToken;
import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.security.AuthPaths;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Tag(name = "Auth", description = "Google / GitHub sign-in and logout")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AuthController {

	static final String INVITE_TOKEN_ATTRIBUTE = "inviteToken";

	/** "Email me about new posts" ticked on the sign-up or invite page before going to Google. */
	static final String NOTIFY_ATTRIBUTE = "notifyNewPosts";

	static final String LOCALE_ATTRIBUTE = "signupLocale";

	/** Where a re-authentication ({@code then=delete-account}) lands after Google: back on the delete-account box. */
	static final String RETURN_ATTRIBUTE = "signinReturn";

	static final String DELETE_ACCOUNT_RETURN = "/me/?reauth=1#delete-account";

	private final AppProperties app;

	private final EntitlementService entitlements;

	private final FeatureFlags flags;

	private final ClientRegistrationRepository registrations;

	private final WelcomeService welcome;

	/**
	 * The only /api endpoint that redirects: starts the Google authorization code flow. With {@code invite}, the
	 * token is kept in the session and applied when Google sends the user back. {@code notify=1} (the newsletter
	 * box on the sign-up / invite page) opts the account in after sign-in, with {@code locale} (vi|en) as its mail
	 * language. {@code then=delete-account} sends a signed-in member back to the delete-account box afterwards (the
	 * fresh sign-in that deleting a Google-only account asks for).
	 */
	@GetMapping(AuthPaths.LOGIN)
	ResponseEntity<Void> login(@RequestParam(required = false) String invite,
			@RequestParam(required = false) String notify, @RequestParam(required = false) String locale,
			@RequestParam(required = false) String then, @RequestParam(required = false) String provider,
			HttpServletRequest request) {
		// provider=github: same session handling, GitHub instead of Google; 404 while GitHub sign-in is not configured.
		String registrationId = provider == null || provider.isEmpty() ? "google" : provider;
		if (!"google".equals(registrationId)
				&& (!"github".equals(registrationId) || registrations.findByRegistrationId(registrationId) == null)) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown sign-in provider");
		}
		if ("delete-account".equals(then)) {
			// A fresh Google sign-in to confirm deleting the account (DELETE /api/me/account): only this fixed path.
			request.getSession()
				.setAttribute(RETURN_ATTRIBUTE, ("en".equalsIgnoreCase(locale) ? "/en" : "") + DELETE_ACCOUNT_RETURN);
		}
		if (invite != null) {
			if (!InviteToken.isWellFormed(invite)) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Malformed invite token");
			}
			request.getSession().setAttribute(INVITE_TOKEN_ATTRIBUTE, invite);
		}
		if ("1".equals(notify) || "true".equalsIgnoreCase(notify)) {
			request.getSession().setAttribute(NOTIFY_ATTRIBUTE, Boolean.TRUE);
			request.getSession().setAttribute(LOCALE_ATTRIBUTE, "en".equalsIgnoreCase(locale) ? "en" : "vi");
		}
		URI authorization = URI.create(app.baseUrl() + AuthPaths.AUTHORIZATION_BASE + "/" + registrationId);
		return ResponseEntity.status(HttpStatus.FOUND).location(authorization).build();
	}

	/**
	 * Cheap session check for the web proxy before it serves a members-only page: the effective tier
	 * ({@code {"tier":"MEMBER"|"PRO","bypass":bool}}), one indexed entitlement read beyond the per-request account
	 * check. Anonymous or expired sessions never reach here (401 from the entry point).
	 */
	@GetMapping(AuthPaths.SESSION)
	ResponseEntity<SessionTier> session(Authentication authentication) {
		SessionUser user = (SessionUser) authentication.getPrincipal();
		Set<Permission> permissions = authentication.getAuthorities()
			.stream()
			.map(GrantedAuthority::getAuthority)
			.filter(a -> a.startsWith(Permission.AUTHORITY_PREFIX))
			.map(a -> Permission.fromKey(a.substring(Permission.AUTHORITY_PREFIX.length())))
			.flatMap(Optional::stream)
			.collect(Collectors.toSet());
		ProStatus status = entitlements.status(user.id(), permissions);
		return ResponseEntity.ok()
			.header("Cache-Control", "no-store")
			.body(new SessionTier(status.tier().name(), status.bypass(),
					flags.isEnabled(Flag.REVIEW_PR, authentication), flags.isEnabled(Flag.LEVEL_TEST, authentication),
					flags.isEnabled(Flag.INCIDENT_LABS, authentication), flags.isEnabled(Flag.NOTEBOOK, authentication),
					flags.isEnabled(Flag.COURSE, authentication), flags.isEnabled(Flag.PET_GARDEN, authentication),
					welcome.required(user.id()), status.maxQuestions()));
	}

	/**
	 * What the web proxy needs to pick the full or the preview page of a Pro question, and whether the pages of
	 * not-yet-launched features exist for this session ({@link FeatureFlags}). {@code onboarding}: a new account that has
	 * not finished nor skipped the mandatory onboarding flow; the web proxy sends it there first, keeping the page it was
	 * heading to as {@code ?next=} (whatever way the account signed in: Google, password, a future provider).
	 * {@code maxQuestions}: reads Max-only interview questions (Max, staff, or paid Pro bought before the cutoff).
	 */
	record SessionTier(String tier, boolean bypass, boolean reviewPr, boolean levelTest, boolean incidentLabs,
			boolean notebook, boolean course, boolean petGarden, boolean onboarding, boolean maxQuestions) {
	}

}
