package com.vinhnq.api.shared.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

/**
 * Features that are not launched yet. One switch per feature, read by the API (endpoints 404), by
 * {@code /api/auth/session} (the web proxy 404s the pages) and by {@code /api/me} (the menu item).
 */
@Component
public class FeatureGates {

	private final boolean reviewPrPublic;

	private final boolean incidentLabsPublic;

	public FeatureGates(@Value("${app.review-pr.public:false}") boolean reviewPrPublic,
			@Value("${app.incident-labs.public:false}") boolean incidentLabsPublic) {
		this.reviewPrPublic = reviewPrPublic;
		this.incidentLabsPublic = incidentLabsPublic;
	}

	/**
	 * "Review an AI-written PR": only the owner (ROLE_OWNER of the effective principal, so never while impersonating a
	 * member) until {@code REVIEW_PR_PUBLIC=true}, then every signed-in member.
	 */
	public boolean reviewPr(Authentication authentication) {
		return ownerUntilLaunch(authentication, reviewPrPublic);
	}

	/**
	 * "Incident labs" (simulated production incidents): same rule, own switch {@code INCIDENT_LABS_PUBLIC}. Tiers (Pro)
	 * are a separate check inside the feature, not here.
	 */
	public boolean incidentLabs(Authentication authentication) {
		return ownerUntilLaunch(authentication, incidentLabsPublic);
	}

	private static boolean ownerUntilLaunch(Authentication authentication, boolean launched) {
		if (authentication == null || !authentication.isAuthenticated()
				|| authentication instanceof AnonymousAuthenticationToken) {
			return false;
		}
		return launched || authentication.getAuthorities()
			.stream()
			.anyMatch(a -> "ROLE_OWNER".equals(a.getAuthority()));
	}

}
