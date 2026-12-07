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

	public FeatureGates(@Value("${app.review-pr.public:false}") boolean reviewPrPublic) {
		this.reviewPrPublic = reviewPrPublic;
	}

	/**
	 * "Review an AI-written PR": only the owner (ROLE_OWNER of the effective principal, so never while impersonating a
	 * member) until {@code REVIEW_PR_PUBLIC=true}, then every signed-in member.
	 */
	public boolean reviewPr(Authentication authentication) {
		if (authentication == null || !authentication.isAuthenticated()
				|| authentication instanceof AnonymousAuthenticationToken) {
			return false;
		}
		return reviewPrPublic || authentication.getAuthorities()
			.stream()
			.anyMatch(a -> "ROLE_OWNER".equals(a.getAuthority()));
	}

}
