package com.vinhnq.api.pro.application;

import com.vinhnq.api.access.application.MemberTiers;
import com.vinhnq.api.pro.domain.ProStatus;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** What the PRO and MAX audiences of feature flags read. Staff are matched as STAFF already, so the bypass is moot. */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ProMemberTiers implements MemberTiers {

	private final EntitlementService entitlements;

	@Override
	@Transactional(readOnly = true)
	public Tier tierOf(long userId) {
		ProStatus status = entitlements.ownStatus(userId);
		if (!status.isPro()) {
			return Tier.FREE;
		}
		return status.max() ? Tier.MAX : Tier.PRO;
	}

}
