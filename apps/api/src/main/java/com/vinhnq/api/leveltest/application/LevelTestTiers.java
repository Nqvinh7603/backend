package com.vinhnq.api.leveltest.application;

import com.vinhnq.api.leveltest.domain.LevelTest.Tier;
import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.application.MaxLaunchService;
import com.vinhnq.api.pro.domain.ProStatus;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * The single place the level test asks for a member's tier, through the pro module's API. An attempt runs as Free or
 * Pro; Max includes Pro (its attempts run as Pro) and adds a shorter limit and the verified-level badge on the public
 * profile. Staff with the Pro bypass count as Pro and Max and are never limited.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestTiers {

	private final EntitlementService entitlements;

	private final MaxLaunchService maxLaunch;

	/** {@code max}: Max is active now; {@code maxVisible}: the member may see Max (launched, or staff preview). */
	public record Resolved(Tier tier, boolean bypass, boolean max, boolean maxVisible) {
	}

	public Resolved of(long userId) {
		ProStatus status = entitlements.status(userId);
		return new Resolved(status.isPro() ? Tier.PRO : Tier.FREE, status.bypass(), hasMax(status),
				status.bypass() || maxLaunch.launched());
	}

	/** Max is launched for everyone (guests included); staff see it earlier through {@link Resolved#maxVisible}. */
	public boolean maxLaunched() {
		return maxLaunch.launched();
	}

	/** Max is active for this member now (staff bypass included). */
	public boolean hasMax(long userId) {
		return hasMax(entitlements.status(userId));
	}

	private static boolean hasMax(ProStatus status) {
		return status.isPro() && status.max();
	}

}
