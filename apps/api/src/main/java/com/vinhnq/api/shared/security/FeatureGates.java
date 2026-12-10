package com.vinhnq.api.shared.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

/**
 * Features that are not launched yet. One switch per feature, read by the API (endpoints 404), by
 * {@code /api/auth/session} (the web proxy 404s the pages), by {@code /api/me} (the menu item) and by the public
 * {@code /api/features} (guests, once launched).
 */
@Component
public class FeatureGates {

	private final boolean reviewPrPublic;

	private final boolean levelTestPublic;

	private final boolean incidentLabsPublic;

	public FeatureGates(@Value("${app.review-pr.public:false}") boolean reviewPrPublic,
			@Value("${app.level-test.public:false}") boolean levelTestPublic,
			@Value("${app.incident-labs.public:false}") boolean incidentLabsPublic) {
		this.reviewPrPublic = reviewPrPublic;
		this.levelTestPublic = levelTestPublic;
		this.incidentLabsPublic = incidentLabsPublic;
	}

	/**
	 * "Review an AI-written PR": only the owner (ROLE_OWNER of the effective principal, so never while impersonating a
	 * member) until {@code REVIEW_PR_PUBLIC=true}, then every signed-in member.
	 */
	public boolean reviewPr(Authentication authentication) {
		if (!signedIn(authentication)) {
			return false;
		}
		return reviewPrPublic || hasRole(authentication, "ROLE_OWNER");
	}

	/**
	 * Java backend level test (09/12/2026): everyone (guests see the intro) once {@code LEVEL_TEST_PUBLIC=true}; until
	 * then only owners and admins, also while they act as a member (to see the free and Pro views).
	 */
	public boolean levelTest(Authentication authentication) {
		if (levelTestPublic) {
			return true;
		}
		if (!signedIn(authentication)) {
			return false;
		}
		return hasRole(authentication, "ROLE_OWNER") || hasRole(authentication, "ROLE_ADMIN") || Impersonation.active();
	}

	/** Whether the level test is open to everyone (launched). */
	public boolean levelTestPublic() {
		return levelTestPublic;
	}

	/**
	 * "Incident labs" (simulated production incidents): only the owner (never while impersonating) until
	 * {@code INCIDENT_LABS_PUBLIC=true}, then every signed-in member. Tiers are checked inside the feature.
	 */
	public boolean incidentLabs(Authentication authentication) {
		if (!signedIn(authentication)) {
			return false;
		}
		return incidentLabsPublic || hasRole(authentication, "ROLE_OWNER");
	}

	private static boolean signedIn(Authentication authentication) {
		return authentication != null && authentication.isAuthenticated()
				&& !(authentication instanceof AnonymousAuthenticationToken);
	}

	private static boolean hasRole(Authentication authentication, String role) {
		return authentication.getAuthorities().stream().anyMatch(a -> role.equals(a.getAuthority()));
	}

}
