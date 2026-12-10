package com.vinhnq.api.pro.application;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Audience;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.access.domain.FlagChanged;
import com.vinhnq.api.pro.domain.MaxLaunch;
import com.vinhnq.api.pro.persistence.MaxLaunchRepository;
import com.vinhnq.api.rbac.domain.Actor;
import java.time.Clock;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The Max launch: the {@link Flag#PRO_MAX} feature flag. STAFF (the default): Max plans, Max checkout and Max-only
 * features exist only for staff with the Pro bypass (owner preview); the API refuses Max orders from everyone else and
 * no public page or mail mentions Max. EVERYONE: on sale. The first launch starts the launch offer
 * ({@link MaxLaunch#VOUCHER}, 7 days), whether it is switched here or in /admin/access.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MaxLaunchService {

	private final MaxLaunchRepository launches;

	private final EntitlementService entitlements;

	private final FeatureFlags flags;

	private final Clock clock;

	@Transactional(readOnly = true)
	public MaxLaunch state() {
		return new MaxLaunch(launched(), launches.launchedAt());
	}

	public boolean launched() {
		return flags.isOpenToEveryone(Flag.PRO_MAX);
	}

	/** Max is visible to this member: launched, or staff with the Pro bypass (preview). */
	@Transactional(readOnly = true)
	public boolean visibleTo(long userId) {
		return launched() || entitlements.bypasses(userId);
	}

	/** The Plans screen's switch: same as choosing EVERYONE / STAFF for the flag (needs features.manage). */
	@Transactional
	public MaxLaunch set(Actor actor, boolean enabled) {
		flags.change(actor, Flag.PRO_MAX, enabled ? Audience.EVERYONE : Audience.STAFF, null);
		return state();
	}

	/**
	 * Runs inside the transaction of the flag change, so the launch and its offer commit together. The offer window
	 * opens only on the first launch and is never restarted.
	 */
	@EventListener
	@CacheEvict(cacheNames = PaymentService.PLANS_CACHE, allEntries = true)
	public void onFlagChanged(FlagChanged event) {
		if (event.flag() != Flag.PRO_MAX || event.after() != Audience.EVERYONE) {
			return;
		}
		Instant now = clock.instant();
		if (launches.markLaunched(now, event.actorId())) {
			launches.openLaunchVoucher(MaxLaunch.VOUCHER, now, now.plus(MaxLaunch.PROMO_LENGTH));
		}
	}

}
