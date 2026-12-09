package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.Entitlement;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.ProPolicy;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.pro.domain.Tier;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.user.application.UserService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Pro entitlements and the effective tier. {@link #grant} is the single way Pro is given: admins (MANUAL), invites
 * (INVITE) and payments (PAYMENT) all go through it. A future payment provider (VietQR auto-reconciliation, card
 * gateway…) only has to call {@link #grantPayment} (or {@code grant} with source PAYMENT) once the money is in.
 */
@Service
public class EntitlementService {

	private final EntitlementRepository entitlements;

	private final UserService users;

	private final Clock clock;

	EntitlementService(EntitlementRepository entitlements, UserService users, Clock clock) {
		this.entitlements = entitlements;
		this.users = users;
		this.clock = clock;
	}

	/** Tier of a user whose permissions are known (the session already carries them). */
	@Transactional(readOnly = true)
	public ProStatus status(long userId, Set<Permission> permissions) {
		if (ProPolicy.bypasses(permissions)) {
			ProStatus own = fromEntitlements(userId);
			return new ProStatus(Tier.PRO, true, own.expiresAt(), own.source());
		}
		return fromEntitlements(userId);
	}

	/** Tier of any user (looks up their role). */
	@Transactional(readOnly = true)
	public ProStatus status(long userId) {
		return status(userId, users.actorOf(users.requireById(userId)).permissions());
	}

	/** Tier from the user's own grants only (staff bypass ignored): what a new grant adds to. */
	@Transactional(readOnly = true)
	public ProStatus ownStatus(long userId) {
		return fromEntitlements(userId);
	}

	private ProStatus fromEntitlements(long userId) {
		Instant now = clock.instant();
		List<Entitlement> live = entitlements.liveFor(userId, now);
		Entitlement current = live.stream().filter(e -> e.isActive(now)).findFirst().orElse(null);
		if (current == null) {
			return ProStatus.MEMBER;
		}
		return new ProStatus(Tier.PRO, false, periodEnd(live, now), current.source());
	}

	/** End of the uninterrupted Pro period that contains {@code now}; null = no end. */
	static Instant periodEnd(List<Entitlement> live, Instant now) {
		Instant end = now;
		boolean extended = true;
		while (extended) {
			extended = false;
			for (Entitlement e : live) {
				if (!e.startsAt().isAfter(end) && (e.expiresAt() == null || e.expiresAt().isAfter(end))) {
					if (e.expiresAt() == null) {
						return null;
					}
					end = e.expiresAt();
					extended = true;
				}
			}
		}
		return end;
	}

	/**
	 * Gives Pro from {@code startsAt} (null = now) to {@code expiresAt} (null = no end). Joins the caller's
	 * transaction; the caller audits and mails.
	 */
	@Transactional
	public long grant(long userId, EntitlementSource source, Instant startsAt, Instant expiresAt, Long grantedBy,
			String note, Long orderId) {
		Instant start = startsAt == null ? clock.instant() : startsAt;
		if (expiresAt != null && !expiresAt.isAfter(start)) {
			throw new com.vinhnq.api.shared.domain.InvalidInputException("The end date must be in the future");
		}
		return entitlements.insert(userId, source, start, expiresAt, grantedBy, note, orderId);
	}

	/**
	 * A paid period of {@code months} plus {@code days} (an order has one of them, the other 0): starts now, or where
	 * the current Pro period ends, so buying again before the end adds the period on top. Idempotent per order (a
	 * second call returns the existing grant's end).
	 * @return the end of the user's Pro period after this grant
	 */
	@Transactional
	public Instant grantPayment(long userId, int months, int days, long orderId, Long confirmedBy, String note) {
		entitlements.lockUser(userId);
		if (entitlements.findByOrder(orderId).isEmpty()) {
			Instant now = clock.instant();
			Instant currentEnd = periodEnd(entitlements.liveFor(userId, now), now);
			boolean hasActive = entitlements.liveFor(userId, now).stream().anyMatch(e -> e.isActive(now));
			if (!(hasActive && currentEnd == null)) {
				Instant start = hasActive ? currentEnd : now;
				Instant end = start.atOffset(ZoneOffset.UTC).plusMonths(months).plusDays(days).toInstant();
				entitlements.insert(userId, EntitlementSource.PAYMENT, start, end, confirmedBy, note, orderId);
			}
		}
		return status(userId).expiresAt();
	}

	/**
	 * Lifetime Pro for a paid order: one PAYMENT entitlement from now with no end. It replaces every live time-limited
	 * entitlement (revoked with a reason), so the member holds exactly one grant afterwards. Idempotent per order.
	 */
	@Transactional
	public void grantLifetime(long userId, long orderId, Long confirmedBy, String note) {
		entitlements.lockUser(userId);
		if (entitlements.findByOrder(orderId).isPresent()) {
			return;
		}
		Instant now = clock.instant();
		entitlements.revokeTimeLimited(userId, now, confirmedBy, "replaced by lifetime Pro (" + note + ")");
		entitlements.insert(userId, EntitlementSource.PAYMENT, now, null, confirmedBy, note, orderId);
	}

	/** The member's own grants give Pro with no end right now (staff bypass alone does not count). */
	@Transactional(readOnly = true)
	public boolean hasLifetime(long userId) {
		ProStatus own = fromEntitlements(userId);
		return own.isPro() && own.expiresAt() == null;
	}

	/**
	 * {@code days} of Pro stacked like a payment: from now, or from where the current Pro period ends. Nothing is added
	 * when the user already has Pro with no end. Joins the caller's transaction (which must make it idempotent).
	 * @return the end of the user's Pro period after this grant (null = no end)
	 */
	@Transactional
	public Instant grantDays(long userId, EntitlementSource source, int days, String note) {
		entitlements.lockUser(userId);
		Instant now = clock.instant();
		List<Entitlement> live = entitlements.liveFor(userId, now);
		boolean hasActive = live.stream().anyMatch(e -> e.isActive(now));
		Instant currentEnd = periodEnd(live, now);
		if (hasActive && currentEnd == null) {
			return null;
		}
		Instant start = hasActive ? currentEnd : now;
		Instant end = start.plus(java.time.Duration.ofDays(days));
		entitlements.insert(userId, source, start, end, null, note, null);
		return end;
	}

	/**
	 * {@code months} of Pro stacked like a payment (from now, or where the current Pro period ends), as source PAYMENT
	 * without an order of its own (a bonus that comes with a paid order). Nothing is added when the user already has Pro
	 * with no end. Joins the caller's transaction (which must make it idempotent).
	 * @return the end of the user's Pro period after this grant (null = no end)
	 */
	@Transactional
	public Instant grantBonusMonths(long userId, int months, Long grantedBy, String note) {
		entitlements.lockUser(userId);
		Instant now = clock.instant();
		List<Entitlement> live = entitlements.liveFor(userId, now);
		boolean hasActive = live.stream().anyMatch(e -> e.isActive(now));
		Instant currentEnd = periodEnd(live, now);
		if (hasActive && currentEnd == null) {
			return null;
		}
		Instant start = hasActive ? currentEnd : now;
		Instant end = start.atOffset(ZoneOffset.UTC).plusMonths(months).toInstant();
		entitlements.insert(userId, EntitlementSource.PAYMENT, start, end, grantedBy, note, null);
		return end;
	}

	/**
	 * A prize: {@code months} of Pro stacked like a payment (from now, or where the current Pro period ends, so it
	 * never shortens anything), source MANUAL with {@code note}. Nothing is added when the user has Pro with no end.
	 * Joins the caller's transaction (which must make it idempotent).
	 * @return the new entitlement's id, empty when nothing was added
	 */
	@Transactional
	public java.util.Optional<Long> grantPrizeMonths(long userId, int months, String note) {
		entitlements.lockUser(userId);
		Instant now = clock.instant();
		List<Entitlement> live = entitlements.liveFor(userId, now);
		boolean hasActive = live.stream().anyMatch(e -> e.isActive(now));
		Instant currentEnd = periodEnd(live, now);
		if (hasActive && currentEnd == null) {
			return java.util.Optional.empty();
		}
		Instant start = hasActive ? currentEnd : now;
		Instant end = start.atOffset(ZoneOffset.UTC).plusMonths(months).toInstant();
		return java.util.Optional.of(entitlements.insert(userId, EntitlementSource.MANUAL, start, end, null, note, null));
	}

	/** Revokes one entitlement (a prize found to be fraud); @return whether it was live and is revoked now. */
	@Transactional
	public boolean revokeEntitlement(long entitlementId, Long by, String reason) {
		return entitlements.revokeOne(entitlementId, clock.instant(), by, reason);
	}

	/** @return how many live entitlements were revoked */
	@Transactional
	public int revokeAll(long userId, Long by, String reason) {
		entitlements.lockUser(userId);
		return entitlements.revokeLive(userId, clock.instant(), by, reason);
	}

}
