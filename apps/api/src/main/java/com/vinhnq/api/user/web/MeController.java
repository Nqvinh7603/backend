package com.vinhnq.api.user.web;

import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RoleSummary;
import com.vinhnq.api.shared.security.Impersonation;
import com.vinhnq.api.shared.security.FeatureGates;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import com.vinhnq.api.user.application.ProTierLookup;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.ConsentSource;
import com.vinhnq.api.user.domain.UserStatus;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Account", description = "The signed-in user")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class MeController {

	private final CurrentUser currentUser;

	private final UserService users;

	private final ProTierLookup tiers;

	private final FeatureGates features;

	@GetMapping("/api/me")
	MeResponse me(@AuthenticationPrincipal SessionUser principal, Authentication authentication) {
		AppUser user = currentUser.of(principal);
		Set<Permission> held = users.actorOf(user).permissions();
		List<String> permissions = held.stream().map(Permission::key).sorted().toList();
		ImpersonationBody impersonation = Impersonation.current().map(ImpersonationBody::of).orElse(null);
		return MeResponse.from(user, permissions, tiers.lookup(user.id(), held), impersonation,
				new FeaturesBody(features.reviewPr(authentication), features.levelTest(authentication),
						features.incidentLabs(authentication)));
	}

	/** Account settings: the newsletter opt-in and the language of mail sent unprompted. */
	@PutMapping("/api/me/preferences")
	PreferencesBody updatePreferences(@AuthenticationPrincipal SessionUser principal,
			@Valid @RequestBody PreferencesBody body) {
		AppUser user = users.updatePreferences(currentUser.of(principal), body.notifyNewPosts(), body.locale());
		return new PreferencesBody(user.notifyNewPosts(), user.locale());
	}

	record PreferencesBody(@NotNull Boolean notifyNewPosts, @Pattern(regexp = "vi|en") String locale) {
	}

	/** {@code source}: prompt (the home card), checkout (/me/pro), paywall (a Pro lock) or settings (/me); defaults to settings. */
	record MarketingBody(@NotNull Boolean consent, @Pattern(regexp = "prompt|checkout|paywall|settings") String source) {
	}

	record MarketingResponse(Instant marketingConsentAt, String marketingConsentSource, Instant marketingOptOutAt,
			boolean notifyNewPosts, boolean marketingPrompt) {

		static MarketingResponse of(AppUser user) {
			return new MarketingResponse(user.marketingConsentAt(), user.marketingConsentSource(),
					user.marketingOptOutAt(), user.notifyNewPosts(), user.shouldPromptMarketing(Instant.now()));
		}

	}

	/** Gives or withdraws consent to marketing email (vouchers, Pro offers, new posts). */
	@PutMapping("/api/me/marketing")
	MarketingResponse updateMarketing(@AuthenticationPrincipal SessionUser principal,
			@Valid @RequestBody MarketingBody body) {
		ConsentSource source = body.source() == null ? ConsentSource.SETTINGS
				: ConsentSource.fromName(body.source());
		return MarketingResponse.of(users.setMarketingConsent(currentUser.of(principal), body.consent(), source));
	}

	/** The X on the home consent card: not shown again for 30 days. */
	@PostMapping("/api/me/marketing/dismiss")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void dismissMarketingPrompt(@AuthenticationPrincipal SessionUser principal) {
		users.dismissMarketingPrompt(currentUser.of(principal));
	}

	/** Not-yet-launched features this session may open (shared.security.FeatureGates): drives the menu only. */
	record FeaturesBody(boolean reviewPr, boolean levelTest, boolean incidentLabs) {
	}

	record RoleBody(String key, String name, int rank) {
	}

	/** Present while the owner ({@code by}) is signed in as this member; the web shows a banner from it. */
	record ImpersonationBody(long by, long targetId, Instant startedAt, Instant expiresAt) {

		static ImpersonationBody of(Impersonation i) {
			return new ImpersonationBody(i.ownerId(), i.targetId(), i.startedAt(), i.expiresAt());
		}

	}

	record MeResponse(long id, String email, String name, String avatarUrl, RoleBody role, List<String> permissions,
			UserStatus status, boolean hasPassword, boolean hasGoogle, boolean notifyNewPosts, String locale,
			String tier, boolean bypass, Instant proExpiresAt, String proSource, Instant marketingConsentAt,
			String marketingConsentSource, Instant marketingOptOutAt, boolean marketingPrompt,
			ImpersonationBody impersonation, FeaturesBody features) {

		static MeResponse from(AppUser user, List<String> permissions, ProTierLookup.ProTier tier,
				ImpersonationBody impersonation, FeaturesBody features) {
			RoleSummary r = user.role();
			return new MeResponse(user.id(), user.email(), user.name(), user.avatarUrl(),
					new RoleBody(r.key(), r.name(), r.rank()), permissions, user.status(), user.hasPassword(),
					user.hasGoogle(), user.notifyNewPosts(), user.locale(), tier.tier(), tier.bypass(),
					tier.expiresAt(), tier.source(), user.marketingConsentAt(), user.marketingConsentSource(),
					// The owner signed in as this member never answers the consent prompt for them.
					user.marketingOptOutAt(), impersonation == null && user.shouldPromptMarketing(Instant.now()),
					impersonation, features);
		}

	}

}
