package com.vinhnq.api.pro.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.pro.domain.AdminGiftCode;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.GiftCode;
import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.GiftRedemption;
import com.vinhnq.api.pro.domain.PlanTier;
import com.vinhnq.api.pro.domain.GiftRedemption.Status;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.ProGiftChanged;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.GiftCodeRepository;
import com.vinhnq.api.pro.persistence.VoucherRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Pro gift codes ("mã tặng Pro", 08/12/2026). Admins create and turn codes off; a member redeems one on /me/pro. A
 * code with {@code unlockAfterCards} > 0 first reserves a slot (RESERVED); {@link #settle} grants its days of Pro
 * (source GIFT, stacked after any current period) once the member did that many distinct server-recorded learning
 * items since the redemption ({@link GiftCodeRepository#learnedSince}; browser-synced progress never counts), or
 * expires the reservation after {@link GiftCode#HOLD} and gives the slot back. Settled when the member opens /me/pro
 * and by the sweep job every few minutes, each under the redemption's row lock, so it happens once.
 */
@Service
public class GiftCodeService {

	private final GiftCodeRepository gifts;

	private final VoucherRepository checks;

	private final EntitlementService entitlements;

	private final EntitlementRepository entitlementRows;

	private final UserService users;

	private final ProMails mails;

	private final AuditService audit;

	private final ApplicationEventPublisher events;

	private final TransactionTemplate tx;

	private final Clock clock;

	private final MaxLaunchService maxLaunch;

	GiftCodeService(GiftCodeRepository gifts, VoucherRepository checks, EntitlementService entitlements,
			EntitlementRepository entitlementRows, UserService users, ProMails mails,
			AuditService audit, ApplicationEventPublisher events, PlatformTransactionManager transactions,
			Clock clock, MaxLaunchService maxLaunch) {
		this.maxLaunch = maxLaunch;
		this.gifts = gifts;
		this.checks = checks;
		this.entitlements = entitlements;
		this.entitlementRows = entitlementRows;
		this.users = users;
		this.mails = mails;
		this.audit = audit;
		this.events = events;
		this.tx = new TransactionTemplate(transactions);
		this.clock = clock;
	}

	/** {@code tier}: null = PRO; MAX gives days of Max on top of the member's Pro. */
	public record NewGift(String code, Integer days, Integer maxRedemptions, Instant validFrom, Instant validUntil,
			Integer unlockAfterCards, Boolean newMembersOnly, String campaign, String note, PlanTier tier) {

		public NewGift(String code, Integer days, Integer maxRedemptions, Instant validFrom, Instant validUntil,
				Integer unlockAfterCards, Boolean newMembersOnly, String campaign, String note) {
			this(code, days, maxRedemptions, validFrom, validUntil, unlockAfterCards, newMembersOnly, campaign, note,
					null);
		}

	}

	/** A member's redemption with how far they are: {@code learned} of {@code redemption.unlockAfterCards()}. */
	public record Progress(GiftRedemption redemption, int learned) {
	}

	/** What {@link #settle} did. */
	public enum Outcome {

		WAITING, UNLOCKED, EXPIRED, DONE

	}

	// --- admin ------------------------------------------------------------------------------------------------

	@Transactional(readOnly = true)
	public PageResult<AdminGiftCode> list(Actor actor, int page, int size) {
		RbacPolicy.require(actor, Permission.PLANS_MANAGE);
		return new PageResult<>(gifts.page(PageResult.offset(page, size), size), page, size, gifts.count());
	}

	/** @throws ConflictException when the code exists (also a turned-off one: codes are never reused) */
	@Transactional
	public AdminGiftCode create(Actor actor, NewGift input) {
		RbacPolicy.require(actor, Permission.PLANS_MANAGE);
		String code = GiftCode.normalize(input.code());
		int days = input.days() == null ? 30 : input.days();
		int max = input.maxRedemptions() == null ? 0 : input.maxRedemptions();
		int unlock = input.unlockAfterCards() == null ? GiftCode.DEFAULT_UNLOCK_AFTER_CARDS : input.unlockAfterCards();
		boolean newOnly = input.newMembersOnly() == null || input.newMembersOnly();
		String campaign = blankToNull(input.campaign());
		String note = blankToNull(input.note());
		GiftCode.validate(code, days, max, input.validFrom(), input.validUntil(), unlock, campaign, note);
		PlanTier tier = input.tier() == null ? PlanTier.PRO : input.tier();
		long id = gifts.insert(code, days, max, input.validFrom(), input.validUntil(), unlock, newOnly, campaign, note,
				actor.userId(), tier)
			.orElseThrow(() -> new ConflictException("Gift code " + code + " already exists"));
		Map<String, Object> detail = new HashMap<>();
		detail.put("code", code);
		detail.put("days", days);
		detail.put("max", max);
		detail.put("unlockAfterCards", unlock);
		detail.put("newMembersOnly", newOnly);
		detail.put("tier", tier.name());
		if (campaign != null) {
			detail.put("campaign", campaign);
		}
		audit.record(actor.userId(), "pro.gift.create", "pro_gift:" + id, detail);
		return adminView(id);
	}

	/** Idempotent. Reservations already taken keep their slot and can still unlock. */
	@Transactional
	public AdminGiftCode deactivate(Actor actor, long id) {
		RbacPolicy.require(actor, Permission.PLANS_MANAGE);
		if (!gifts.deactivate(id)) {
			throw new NotFoundException("No gift code " + id);
		}
		audit.record(actor.userId(), "pro.gift.deactivate", "pro_gift:" + id, Map.of());
		return adminView(id);
	}

	private AdminGiftCode adminView(long id) {
		return gifts.findAdmin(id).orElseThrow(() -> new NotFoundException("No gift code " + id));
	}

	// --- member -----------------------------------------------------------------------------------------------

	/**
	 * Redeems {@code rawCode} for the member. A second call for a code they hold reserved returns that reservation.
	 * Checks count against the checkout voucher-check budget (code guessing), in their own transaction.
	 * @throws ProException gift_not_found, gift_expired, gift_used_up, gift_already_used, gift_new_members_only,
	 * gift_hold_expired, rate_limited
	 */
	public Progress redeem(AppUser user, String rawCode) {
		Instant now = clock.instant();
		long recent = tx.execute(s -> checks.recordCheck(user.id(), now.minus(PaymentService.VOUCHER_CHECK_WINDOW)));
		if (recent > PaymentService.VOUCHER_CHECKS) {
			throw new ProException(429, "rate_limited", "Too many code checks; try again in a few minutes");
		}
		String code = GiftCode.normalize(rawCode);
		if (code == null || !GiftCode.CODE.matcher(code).matches()) {
			throw GiftCode.exception(GiftCode.NOT_FOUND);
		}
		return tx.execute(s -> redeemNow(user, code, now));
	}

	private Progress redeemNow(AppUser user, String code, Instant now) {
		GiftCode gift = gifts.findByCode(code)
			// Mã tặng Max trước khi Max ra mắt: như không tồn tại với thành viên (nhân sự vẫn thử được).
			.filter(g -> g.tier() != PlanTier.MAX || maxLaunch.visibleTo(user.id()))
			.orElseThrow(() -> GiftCode.exception(GiftCode.NOT_FOUND));
		Optional<GiftRedemption> existing = gifts.findRedemption(gift.id(), user.id());
		if (existing.isPresent()) {
			return again(existing.get(), now);
		}
		String problem = gift.problem(now);
		if (problem != null) {
			throw GiftCode.exception(problem);
		}
		// One Pro change at a time per member (the same lock grants and payments take).
		entitlementRows.lockUser(user.id());
		if (gift.newMembersOnly() && gifts.everHadPro(user.id())) {
			throw GiftCode.exception(GiftCode.MEMBERS_ONLY);
		}
		Optional<Long> inserted = gifts.insertRedemption(gift.id(), user.id(), now, now.plus(GiftCode.HOLD));
		if (inserted.isEmpty()) {
			// The same member redeemed it in a parallel request that committed first.
			return again(gifts.findRedemption(gift.id(), user.id()).orElseThrow(), now);
		}
		if (!gifts.takeSlot(gift.id())) {
			// Rolls the redemption back with the transaction.
			throw GiftCode.exception(GiftCode.USED_UP);
		}
		audit.record(user.id(), "pro.gift.redeem", "pro_gift:" + gift.id(), Map.of("code", code));
		events.publishEvent(new ProGiftChanged(user.id(), code, ProGiftChanged.Change.REDEEMED));
		long id = inserted.get();
		if (gift.unlockAfterCards() == 0) {
			settleLocked(gifts.lockRedemption(id).orElseThrow(), now);
		}
		return progressOf(gifts.findRedemption(gift.id(), user.id()).orElseThrow());
	}

	private Progress again(GiftRedemption redemption, Instant now) {
		return switch (redemption.status()) {
			case RESERVED -> {
				settleLocked(gifts.lockRedemption(redemption.id()).orElseThrow(), now);
				GiftRedemption fresh = gifts.findRedemption(redemption.codeId(), redemption.userId()).orElseThrow();
				if (fresh.status() == Status.EXPIRED) {
					throw closed(fresh);
				}
				yield progressOf(fresh);
			}
			case UNLOCKED -> throw GiftCode.exception(GiftCode.ALREADY_USED);
			case EXPIRED -> throw closed(redemption);
		};
	}

	private static ProException closed(GiftRedemption redemption) {
		return GiftCode.exception(redemption.closedEarly() ? GiftCode.MEMBERS_ONLY : GiftCode.HOLD_EXPIRED);
	}

	/** The member's newest redemption, settled first (so coming back after learning unlocks at once). */
	@Transactional
	public Optional<Progress> current(long userId) {
		Optional<GiftRedemption> latest = gifts.latestFor(userId);
		if (latest.isEmpty()) {
			return Optional.empty();
		}
		if (latest.get().status() == Status.RESERVED) {
			settleLocked(gifts.lockRedemption(latest.get().id()).orElseThrow(), clock.instant());
		}
		return gifts.latestFor(userId).map(this::progressOf);
	}

	private Progress progressOf(GiftRedemption r) {
		int learned = switch (r.status()) {
			case RESERVED -> Math.min(r.unlockAfterCards(), gifts.learnedSince(r.userId(), r.redeemedAt()));
			case UNLOCKED -> r.unlockAfterCards();
			case EXPIRED -> 0;
		};
		return new Progress(r, learned);
	}

	// --- settling ---------------------------------------------------------------------------------------------

	/** Unlocks or expires one reservation if it is due; a settled one is left as it is. */
	@Transactional
	public Outcome settle(long redemptionId, Instant now) {
		return gifts.lockRedemption(redemptionId).map(r -> settleLocked(r, now)).orElse(Outcome.DONE);
	}

	/** Ids of reserved redemptions after {@code afterId} (the sweep's keyset). */
	@Transactional(readOnly = true)
	public List<Long> reservedAfter(long afterId, int limit) {
		return gifts.reservedAfter(afterId, limit);
	}

	public Instant now() {
		return clock.instant();
	}

	private Outcome settleLocked(GiftRedemption r, Instant now) {
		if (r.status() != Status.RESERVED) {
			return Outcome.DONE;
		}
		int learned = gifts.learnedSince(r.userId(), r.redeemedAt());
		if (learned >= r.unlockAfterCards()) {
			entitlementRows.lockUser(r.userId());
			if (r.newMembersOnly() && gifts.gotProWithoutPaying(r.userId(), r.redeemedAt())) {
				// Still for new members only when it opens. Paying while learning keeps the gift.
				close(r, now, learned);
				return Outcome.EXPIRED;
			}
			unlock(r, now);
			return Outcome.UNLOCKED;
		}
		if (!now.isBefore(r.holdUntil())) {
			close(r, now, learned);
			return Outcome.EXPIRED;
		}
		return Outcome.WAITING;
	}

	/** Ends a reservation without giving Pro; its slot goes back to the code. */
	private void close(GiftRedemption r, Instant now, int learned) {
		gifts.markExpired(r.id(), now);
		gifts.releaseSlot(r.codeId());
		audit.record(null, "pro.gift.expire", "pro_gift:" + r.codeId(),
				Map.of("code", r.code(), "userId", r.userId(), "learned", learned));
		events.publishEvent(new ProGiftChanged(r.userId(), r.code(), ProGiftChanged.Change.EXPIRED));
	}

	/** The caller holds the member's lock. */
	private void unlock(GiftRedemption r, Instant now) {
		ProStatus before = entitlements.ownStatus(r.userId());
		Instant end = entitlements.grantDays(r.userId(), r.tier(), EntitlementSource.GIFT, r.days(), "gift " + r.code());
		gifts.markUnlocked(r.id(), now, end);
		Map<String, Object> detail = new HashMap<>();
		detail.put("code", r.code());
		detail.put("userId", r.userId());
		detail.put("days", r.days());
		if (r.tier() == PlanTier.MAX) {
			detail.put("tier", "MAX");
		}
		if (end != null) {
			detail.put("proUntil", end.toString());
		}
		audit.record(null, "pro.gift.unlock", "pro_gift:" + r.codeId(), detail);
		events.publishEvent(new ProGiftChanged(r.userId(), r.code(), ProGiftChanged.Change.UNLOCKED));
		if (r.tier() == PlanTier.MAX) {
			AccessTimeline timeline = entitlements.timeline(r.userId());
			mails.maxGiftUnlocked(users.requireById(r.userId()), timeline.maxUntil(), timeline, r.code(), r.campaign());
		}
		else if (end != null) {
			// Nothing to tell when the member already had Pro with no end (grantDays added nothing).
			AppUser user = users.requireById(r.userId());
			mails.giftUnlocked(user, before.isPro(), before.expiresAt(), end, r.code(), r.campaign());
		}
	}

	private static String blankToNull(String value) {
		return value == null || value.isBlank() ? null : value.strip();
	}

}
