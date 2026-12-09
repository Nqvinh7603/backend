package com.vinhnq.api.referral.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.referral.domain.AdminReferral;
import com.vinhnq.api.referral.domain.Learning;
import com.vinhnq.api.referral.domain.ReferralFilter;
import com.vinhnq.api.referral.domain.ReferralGrant;
import com.vinhnq.api.referral.domain.ReferralRules;
import com.vinhnq.api.referral.domain.ReferralStatus;
import com.vinhnq.api.referral.persistence.ReferralRepository;
import com.vinhnq.api.referral.persistence.ReferralRepository.Locked;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.ForbiddenException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Admin review of referrals: the list (users.read), and two actions (members.approve, the permission that grants and
 * revokes Pro). Approve pays a BLOCKED or EXPIRED referral exactly as the automatic settlement would
 * ({@link ReferralService#grantFor}); when a cap cuts the referrer's days the admin must confirm with overrideCaps.
 * Block stops a PENDING referral (reason {@value #MANUAL}). A REWARDED referral cannot be blocked: its days are stacked
 * into the members' Pro periods and the entitlement service can only revoke all of a member's Pro, not one referral's
 * days. Both actions follow the user-management rank rule (both people rank below you, neither is you) and are
 * audited without emails.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReferralAdminService {

	/** Blocked by an admin. */
	public static final String MANUAL = "manual";

	private final ReferralRepository referrals;

	private final ReferralService service;

	private final UserService users;

	private final AuditService audit;

	private final Clock clock;

	@Transactional(readOnly = true)
	public PageResult<AdminReferral> page(Actor actor, String status, String q, int page, int size) {
		RbacPolicy.require(actor, Permission.ANALYTICS_READ);
		ReferralFilter filter = ReferralFilter.parse(status);
		if (filter == null) {
			throw new InvalidInputException("Unknown status " + status);
		}
		Instant now = clock.instant();
		String like = like(q);
		var rows = referrals.adminPage(filter, like, PageResult.offset(page, size), size)
			.stream()
			.map(r -> withEvidence(r, now))
			.toList();
		return new PageResult<>(rows, page, size, referrals.adminCount(filter, like));
	}

	@Transactional(readOnly = true)
	public AdminReferral one(Actor actor, long id) {
		RbacPolicy.require(actor, Permission.ANALYTICS_READ);
		return withEvidence(referrals.adminOne(id).orElseThrow(() -> new NotFoundException("No referral " + id)),
				clock.instant());
	}

	/** What approving would grant now (nothing is written). Null when the referral cannot be approved. */
	@Transactional(readOnly = true)
	public ReferralGrant preview(Actor actor, long id) {
		RbacPolicy.require(actor, Permission.ANALYTICS_READ);
		AdminReferral referral = referrals.adminOne(id).orElseThrow(() -> new NotFoundException("No referral " + id));
		if (referral.status() != ReferralStatus.BLOCKED && referral.status() != ReferralStatus.EXPIRED) {
			return null;
		}
		return service.grantFor(users.findById(referral.referrer().id()).orElse(null), clock.instant());
	}

	/**
	 * Pays a BLOCKED or EXPIRED referral. Idempotent: an already REWARDED referral is returned unchanged.
	 * @param overrideCaps pay although a monthly or lifetime cap cuts the referrer's days (they get what the cap leaves)
	 */
	@Transactional
	public AdminReferral approve(Actor actor, long id, boolean overrideCaps) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		Locked referral = referrals.lockById(id).orElseThrow(() -> new NotFoundException("No referral " + id));
		AppUser referrer = users.findById(referral.referrerId()).orElse(null);
		AppUser friend = users.findById(referral.referredUserId())
			.orElseThrow(() -> new NotFoundException("No user " + referral.referredUserId()));
		checkCanAct(actor, referral, referrer, friend);
		if (referral.status() == ReferralStatus.REWARDED) {
			return one(actor, id);
		}
		if (referral.status() == ReferralStatus.PENDING) {
			throw new ConflictException(
					"This referral is still pending: it pays itself once the friend studies enough, or block it");
		}
		if (!friend.isActive()) {
			throw new ConflictException("The invited account is disabled; it cannot be rewarded");
		}
		referrals.lockReferrer(referral.referrerId());
		ReferralGrant grant = service.grantFor(referrer, clock.instant());
		if (grant.capped() && !overrideCaps) {
			throw new ConflictException(grant.limit().equals(ReferralGrant.MONTHLY_CAP)
					? "The referrer already has " + ReferralRules.MONTH_REWARD_CAP
							+ " rewards this month, so they would get 0 days; confirm with overrideCaps to pay the friend anyway"
					: "The referrer is near the " + ReferralRules.LIFETIME_DAY_CAP + "-day lifetime cap, so they would get "
							+ grant.referrerDays() + " days; confirm with overrideCaps to pay anyway");
		}
		service.grantDays(id, friend, referrer, grant);
		referrals.markApproved(id, grant.referrerDays(), grant.referredDays(), actor.userId());
		Map<String, Object> detail = transition(referral, ReferralStatus.REWARDED);
		detail.put("referrerDays", grant.referrerDays());
		detail.put("referredDays", grant.referredDays());
		if (grant.limit() != null) {
			detail.put("limit", grant.limit());
		}
		if (overrideCaps && grant.capped()) {
			detail.put("overrideCaps", true);
		}
		audit.record(actor.userId(), "referral.approve", "referral:" + id, detail);
		return one(actor, id);
	}

	/** Blocks a PENDING referral for good (reason {@value #MANUAL}). Idempotent on an already BLOCKED one. */
	@Transactional
	public AdminReferral block(Actor actor, long id) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		Locked referral = referrals.lockById(id).orElseThrow(() -> new NotFoundException("No referral " + id));
		checkCanAct(actor, referral, users.findById(referral.referrerId()).orElse(null),
				users.findById(referral.referredUserId()).orElse(null));
		switch (referral.status()) {
			case BLOCKED -> {
				return one(actor, id);
			}
			case REWARDED -> throw new ConflictException("This referral was already rewarded. Its Pro days are part of "
					+ "the members' Pro periods and cannot be taken back one referral at a time; revoke Pro from the "
					+ "person's page if needed");
			case EXPIRED -> throw new ConflictException("This referral expired; it can no longer pay");
			case PENDING -> {
				referrals.markBlocked(id, MANUAL);
				Map<String, Object> detail = transition(referral, ReferralStatus.BLOCKED);
				detail.put("reason", MANUAL);
				audit.record(actor.userId(), "referral.block", "referral:" + id, detail);
				return one(actor, id);
			}
		}
		throw new IllegalStateException("unreachable");
	}

	/** Same hierarchy as user management: never your own referral, only people ranked strictly below you. */
	private static void checkCanAct(Actor actor, Locked referral, AppUser referrer, AppUser friend) {
		if (actor.userId() == referral.referrerId() || actor.userId() == referral.referredUserId()) {
			throw new ForbiddenException("You cannot act on a referral you are part of");
		}
		for (AppUser user : new AppUser[] { referrer, friend }) {
			if (user != null && user.role().rank() >= actor.role().rank()) {
				throw new ForbiddenException("You can only act on referrals of users whose role ranks below yours");
			}
		}
	}

	private static Map<String, Object> transition(Locked referral, ReferralStatus to) {
		Map<String, Object> detail = new HashMap<>();
		detail.put("from", referral.status().name());
		detail.put("to", to.name());
		if (referral.reason() != null) {
			detail.put("previousReason", referral.reason());
		}
		return detail;
	}

	/** Server-recorded study of the friend in the activation window (sign-up to 14 days later, or now). */
	private AdminReferral withEvidence(AdminReferral referral, Instant now) {
		Instant deadline = ReferralRules.deadline(referral.createdAt());
		Instant until = now.isBefore(deadline) ? now : deadline;
		Learning learning = referrals.serverLearning(referral.friend().id(), referral.createdAt(), until);
		return referral.withEvidence(learning);
	}

	private static String like(String q) {
		if (q == null || q.isBlank()) {
			return null;
		}
		String escaped = q.strip().toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
		return "%" + escaped + "%";
	}

}
