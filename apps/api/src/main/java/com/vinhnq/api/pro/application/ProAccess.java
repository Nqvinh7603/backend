package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.shared.security.SessionUser;
import org.springframework.stereotype.Component;

/**
 * Guard for Pro-only features (mock interview data, the code runner…): throws {@code 403 pro_required} unless the
 * user is Pro or staff with a bypass permission.
 */
@Component
public class ProAccess {

	private final EntitlementService entitlements;

	ProAccess(EntitlementService entitlements) {
		this.entitlements = entitlements;
	}

	public ProStatus requirePro(SessionUser principal) {
		if (principal == null) {
			throw new ProException(401, "unauthenticated", "Sign in required");
		}
		return requirePro(principal.id());
	}

	public ProStatus requirePro(long userId) {
		ProStatus status = entitlements.status(userId);
		if (!status.isPro()) {
			throw ProException.proRequired();
		}
		return status;
	}

}
