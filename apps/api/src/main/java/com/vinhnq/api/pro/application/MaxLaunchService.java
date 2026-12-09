package com.vinhnq.api.pro.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.pro.domain.MaxLaunch;
import com.vinhnq.api.pro.persistence.MaxLaunchRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.shared.domain.ForbiddenException;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The Max launch switch. Off (the default): Max plans, Max checkout and Max-only features exist only for staff with
 * the Pro bypass (owner preview); the API refuses Max orders from everyone else and no public page or mail mentions
 * Max. Only the owner switches it. The first switch-on starts the launch offer ({@link MaxLaunch#VOUCHER}, 7 days).
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MaxLaunchService {

	private final MaxLaunchRepository launches;

	private final EntitlementService entitlements;

	private final AuditService audit;

	private final Clock clock;

	@Transactional(readOnly = true)
	public MaxLaunch state() {
		return launches.get();
	}

	@Transactional(readOnly = true)
	public boolean launched() {
		return launches.get().enabled();
	}

	/** Max is visible to this member: launched, or staff with the Pro bypass (preview). */
	@Transactional(readOnly = true)
	public boolean visibleTo(long userId) {
		return launched() || entitlements.bypasses(userId);
	}

	/** Owner only. Switching on the first time opens the launch-offer voucher for 7 days from now. */
	@Transactional
	@CacheEvict(cacheNames = PaymentService.PLANS_CACHE, allEntries = true)
	public MaxLaunch set(Actor actor, boolean enabled) {
		if (!actor.isOwner()) {
			throw new ForbiddenException("Only the owner can launch Max");
		}
		MaxLaunch before = launches.lock();
		if (before.enabled() == enabled) {
			return before;
		}
		Instant now = clock.instant();
		launches.set(enabled, now, actor.userId());
		if (enabled && before.launchedAt() == null) {
			launches.openLaunchVoucher(MaxLaunch.VOUCHER, now, now.plus(MaxLaunch.PROMO_LENGTH));
		}
		audit.record(actor.userId(), "pro.max.launch", "pro_max_launch:1", Map.of("enabled", enabled));
		return launches.get();
	}

}
