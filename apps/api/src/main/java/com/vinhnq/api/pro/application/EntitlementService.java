package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.Entitlement;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.MaxQuestions;
import com.vinhnq.api.pro.domain.PlanTier;
import com.vinhnq.api.pro.domain.ProPolicy;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.pro.domain.Tier;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.user.application.UserService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Pro / Max entitlements and the effective tier. {@link #grant} is the single way Pro is given with explicit dates
 * (admins MANUAL, invites INVITE); paid and gifted time stacks through {@link #grantPayment}, {@link #grantDays},
 * {@link #grantBonusMonths} (Pro) and {@link #grantMax} (Max). The time rules (Max on top of Pro, Pro frozen while
 * Max runs, never lost) live in {@link AccessTimeline}.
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
			return new ProStatus(Tier.PRO, true, own.expiresAt(), own.source(), true, own.maxUntil(), true);
		}
		return fromEntitlements(userId);
	}

	/** Tier of any user (looks up their role). */
	@Transactional(readOnly = true)
	public ProStatus status(long userId) {
		return status(userId, users.actorById(userId).permissions());
	}

	/** Staff whose permissions see every Pro / Max feature anyway (and preview Max before its launch). */
	@Transactional(readOnly = true)
	public boolean bypasses(long userId) {
		return ProPolicy.bypasses(users.actorById(userId).permissions());
	}

	/** Tier from the user's own grants only (staff bypass ignored): what a new grant adds to. */
	@Transactional(readOnly = true)
	public ProStatus ownStatus(long userId) {
		return fromEntitlements(userId);
	}

	/** The user's own paid access now: Max until when, then how much Pro (staff bypass ignored). */
	@Transactional(readOnly = true)
	public AccessTimeline timeline(long userId) {
		Instant now = clock.instant();
		return AccessTimeline.of(entitlements.liveFor(userId, now), now);
	}

	private ProStatus fromEntitlements(long userId) {
		Instant now = clock.instant();
		List<Entitlement> live = entitlements.liveFor(userId, now);
		Entitlement current = live.stream().filter(e -> e.isActive(now)).findFirst().orElse(null);
		if (current == null) {
			return ProStatus.MEMBER;
		}
		AccessTimeline timeline = AccessTimeline.of(live, now);
		return new ProStatus(Tier.PRO, false, timeline.accessUntil(), current.source(), timeline.max(),
				timeline.maxUntil(), timeline.max() || MaxQuestions.grandfathered(live, now));
	}

	/** End of the uninterrupted paid period that contains {@code now}; null = no end. */
	static Instant periodEnd(List<Entitlement> live, Instant now) {
		return AccessTimeline.chainEnd(live, now);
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
			throw new InvalidInputException("The end date must be in the future");
		}
		return entitlements.insert(userId, source, start, expiresAt, grantedBy, note, orderId);
	}

	/**
	 * A paid Pro period of {@code months} plus {@code days} (an order has one of them, the other 0): starts now, where
	 * the current Pro ends, or (Max active) after Max and the Pro it froze, so nothing already paid is lost.
	 * Idempotent per order.
	 * @return the end of the user's paid period after this grant (null = no end)
	 */
	@Transactional
	public Instant grantPayment(long userId, int months, int days, long orderId, Long confirmedBy, String note) {
		entitlements.lockUser(userId);
		if (entitlements.findByOrder(orderId).isEmpty()) {
			stackPro(userId, EntitlementSource.PAYMENT, months, days, confirmedBy, note, orderId);
		}
		return status(userId).expiresAt();
	}

	/**
	 * Max for {@code months} plus {@code days}, on top of Pro. It starts where the current Max ends (else now), and
	 * every time-limited Pro row still running then moves by the Max length (frozen; each move is logged in
	 * entitlement_shift), so that Pro resumes when Max ends. Lifetime Pro needs no move. Idempotent per order
	 * ({@code orderId} non-null). Joins the caller's transaction; the caller audits and mails.
	 * @return the end of the user's Max after this grant
	 */
	@Transactional
	public Instant grantMax(long userId, EntitlementSource source, int months, int days, Long orderId, Long grantedBy,
			String note) {
		entitlements.lockUser(userId);
		if (orderId != null) {
			Optional<Entitlement> existing = entitlements.findByOrder(orderId);
			if (existing.isPresent()) {
				return existing.get().expiresAt();
			}
		}
		Instant now = clock.instant();
		List<Entitlement> live = entitlements.liveFor(userId, now);
		Instant start = AccessTimeline.of(live, now).maxStart();
		Instant end = start.atOffset(ZoneOffset.UTC).plusMonths(months).plusDays(days).toInstant();
		if (!end.isAfter(start)) {
			throw new InvalidInputException("Max needs a positive length");
		}
		long maxId = entitlements.insert(userId, PlanTier.MAX, source, start, end, grantedBy, note, orderId);
		for (AccessTimeline.Shift shift : AccessTimeline.freeze(live, start, Duration.between(start, end))) {
			entitlements.shift(shift.row(), shift.newStartsAt(), shift.newExpiresAt(), maxId);
		}
		return end;
	}

	/**
	 * What a paid Max order did: Max from {@code start} until {@code end}; the credited Pro rows ended at the Max
	 * start ({@code cut}) or dropped ({@code dropped}). Both lists are empty when the order was granted before.
	 */
	public record MaxGrant(Instant start, Instant end, List<Long> cut, List<Long> dropped) {
	}

	/**
	 * {@link #grantMax} for a paid order that credited Pro ({@code MaxCredit}): the {@code credited} rows still live are
	 * used up at the Max start (ended there, or revoked when they start later), the rest of the Pro is frozen and
	 * resumes right after Max. Credited rows that are gone or changed are taken as they are now: the price paid stands
	 * and no free time is ever added. Idempotent per order.
	 */
	@Transactional
	public MaxGrant grantPaidMax(long userId, int months, int days, long orderId, Long grantedBy, String note,
			Set<Long> credited) {
		entitlements.lockUser(userId);
		Optional<Entitlement> existing = entitlements.findByOrder(orderId);
		if (existing.isPresent()) {
			return new MaxGrant(existing.get().startsAt(), existing.get().expiresAt(), List.of(), List.of());
		}
		Instant now = clock.instant();
		List<Entitlement> live = entitlements.liveFor(userId, now);
		Instant start = AccessTimeline.of(live, now).maxStart();
		Instant end = start.atOffset(ZoneOffset.UTC).plusMonths(months).plusDays(days).toInstant();
		if (!end.isAfter(start)) {
			throw new InvalidInputException("Max needs a positive length");
		}
		long maxId = entitlements.insert(userId, PlanTier.MAX, EntitlementSource.PAYMENT, start, end, grantedBy, note,
				orderId);
		AccessTimeline.Upgrade upgrade = AccessTimeline.upgrade(live, start, Duration.between(start, end), credited);
		List<Long> cut = new java.util.ArrayList<>();
		List<Long> dropped = new java.util.ArrayList<>();
		for (Entitlement e : upgrade.cut()) {
			if (entitlements.endAt(e.id(), start)) {
				cut.add(e.id());
			}
		}
		for (Entitlement e : upgrade.dropped()) {
			if (entitlements.revokeOne(e.id(), now, grantedBy, "credited to Max (" + note + ")")) {
				dropped.add(e.id());
			}
		}
		for (AccessTimeline.Shift shift : upgrade.shifts()) {
			entitlements.shift(shift.row(), shift.newStartsAt(), shift.newExpiresAt(), maxId);
		}
		return new MaxGrant(start, end, cut, dropped);
	}

	/**
	 * Lifetime Pro for a paid order: one PAYMENT entitlement from now with no end. It replaces every live time-limited
	 * Pro entitlement (revoked with a reason), so the member holds exactly one Pro grant afterwards; Max stays.
	 * Idempotent per order.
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

	/** The member's own grants give Pro with no end (staff bypass alone does not count; Max on top or not). */
	@Transactional(readOnly = true)
	public boolean hasLifetime(long userId) {
		return timeline(userId).proLifetime();
	}

	/**
	 * {@code days} of Pro stacked like a payment (after the current Pro, or after Max and the Pro it froze). Nothing is
	 * added when the user already has Pro with no end. Joins the caller's transaction (which must make it idempotent).
	 * @return the end of the user's paid period after this grant (null = no end, nothing added)
	 */
	@Transactional
	public Instant grantDays(long userId, EntitlementSource source, int days, String note) {
		return grantDays(userId, PlanTier.PRO, source, days, note);
	}

	/**
	 * Like {@link #grantDays(long, EntitlementSource, int, String)}; tier MAX gives {@code days} of Max instead (always
	 * added, on top of any Pro).
	 * @return the end of the user's paid period after this grant (null = no end)
	 */
	@Transactional
	public Instant grantDays(long userId, PlanTier tier, EntitlementSource source, int days, String note) {
		entitlements.lockUser(userId);
		if (tier == PlanTier.MAX) {
			grantMax(userId, source, 0, days, null, null, note);
		}
		else if (!stackPro(userId, source, 0, days, null, note, null)) {
			return null;
		}
		return status(userId).expiresAt();
	}

	/**
	 * {@code months} of Pro stacked like a payment, as source PAYMENT without an order of its own (a bonus that comes
	 * with a paid order). Nothing is added when the user already has Pro with no end. Joins the caller's transaction
	 * (which must make it idempotent).
	 * @return the end of the user's paid period after this grant (null = no end)
	 */
	@Transactional
	public Instant grantBonusMonths(long userId, int months, Long grantedBy, String note) {
		entitlements.lockUser(userId);
		if (!stackPro(userId, EntitlementSource.PAYMENT, months, 0, grantedBy, note, null)) {
			return null;
		}
		return status(userId).expiresAt();
	}

	/** @return false when nothing was added (the user has Pro with no end) */
	private boolean stackPro(long userId, EntitlementSource source, int months, int days, Long grantedBy, String note,
			Long orderId) {
		Instant now = clock.instant();
		Instant start = AccessTimeline.proStart(entitlements.liveFor(userId, now), now);
		if (start == null) {
			return false;
		}
		Instant end = start.atOffset(ZoneOffset.UTC).plusMonths(months).plusDays(days).toInstant();
		entitlements.insert(userId, PlanTier.PRO, source, start, end, grantedBy, note, orderId);
		return true;
	}

	/**
	 * A prize: {@code months} of Pro (plan PRO, source MANUAL with {@code note}) stacked like any Pro grant
	 * ({@link AccessTimeline#proStart}: from now, or where the running Pro chain ends; Max time is left as is), so it
	 * never shortens anything. Nothing is added when the user has Pro with no end. Joins the caller's transaction
	 * (which must make it idempotent).
	 * @return the new entitlement's id, empty when nothing was added
	 */
	@Transactional
	public java.util.Optional<Long> grantPrizeMonths(long userId, int months, String note) {
		entitlements.lockUser(userId);
		Instant now = clock.instant();
		Instant start = AccessTimeline.proStart(entitlements.liveFor(userId, now), now);
		if (start == null) {
			return java.util.Optional.empty();
		}
		Instant end = start.atOffset(ZoneOffset.UTC).plusMonths(months).toInstant();
		return java.util.Optional.of(entitlements.insert(userId, PlanTier.PRO, EntitlementSource.MANUAL, start, end, null,
				note, null));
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
