package com.vinhnq.api.leveltest.application;

import com.vinhnq.api.leveltest.domain.LevelTest.Tier;
import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.domain.ProStatus;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * The single place the level test asks for a member's tier. Today: the Pro entitlement check (staff count as Pro).
 * When the Free / Pro / Max tiers land (separate PR, {@code canUse}), only this class changes; Max is treated as Pro.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestTiers {

	private final EntitlementService entitlements;

	public record Resolved(Tier tier, boolean bypass) {
	}

	public Resolved of(long userId) {
		ProStatus status = entitlements.status(userId);
		return new Resolved(status.isPro() ? Tier.PRO : Tier.FREE, status.bypass());
	}

}
