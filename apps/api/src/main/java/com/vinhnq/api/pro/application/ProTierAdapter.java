package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.user.application.ProTierLookup;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ProTierAdapter implements ProTierLookup {

	private final EntitlementService entitlements;

	@Override
	public ProTier lookup(long userId, Set<Permission> permissions) {
		ProStatus status = entitlements.status(userId, permissions);
		return new ProTier(status.tier().name(), status.bypass(), status.expiresAt(),
				status.source() == null ? null : status.source().name(), status.max(),
				status.maxQuestions());
	}

}
