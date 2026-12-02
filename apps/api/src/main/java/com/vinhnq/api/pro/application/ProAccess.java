package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.shared.security.SessionUser;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Guard for Pro-only features (mock interview data, the code runner…): throws {@code 403 pro_required} unless the
 * user is Pro or staff with a bypass permission.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ProAccess {

	private final EntitlementService entitlements;

	public ProStatus requirePro(SessionUser principal) {
		if (principal == null) {
			throw new ProException(401, "unauthenticated", "Sign in required");
		}
		return requirePro(principal.id());
	}

	/** Same rule as {@link #requirePro(long)}, as a yes/no for responses that show what the member may do. */
	public boolean isPro(long userId) {
		return entitlements.status(userId).isPro();
	}

	public ProStatus requirePro(long userId) {
		ProStatus status = entitlements.status(userId);
		if (!status.isPro()) {
			throw ProException.proRequired();
		}
		return status;
	}

}
