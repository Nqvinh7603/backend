package com.vinhnq.api.referral.application;

import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.referral.domain.ReferralCode;
import com.vinhnq.api.referral.domain.ReferralGrant;
import com.vinhnq.api.referral.domain.ReferralOverview;
import com.vinhnq.api.referral.domain.ReferralRules;
import com.vinhnq.api.referral.domain.ReferralStats;
import com.vinhnq.api.referral.domain.ReferralStatus;
import com.vinhnq.api.referral.persistence.ReferralRepository;
import com.vinhnq.api.referral.persistence.ReferralRepository.Pending;
import com.vinhnq.api.referral.persistence.ReferralRepository.PendingRef;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Member referrals. {@link #capture} stores who referred a new account (from the sr_rf cookie of the sign-up request);
 * {@link #verified} notes its verification; {@link #settle} (on verification and from the referral job) pays both
 * sides once that friend also studied ({@link ReferralRules}: counted from events the API recorded itself, never from
 * the progress document a client writes), or expires the referral. Each runs in its own
 * transaction after the sign-up / verification committed, so a referral problem never undoes an account.
 */
@Slf4j
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReferralService {

	/** Blocked: the new account uses the referrer's mailbox (case, +tag, Gmail dots). */
	public static final String SAME_EMAIL = "same_email";

	/** Blocked: signed up in a browser where the referrer opened their own invite page. */
	public static final String SAME_DEVICE = "same_device";

	/** Rewarded, but the referrer got no days: {@link ReferralRules#MONTH_REWARD_CAP} rewards this month already. */
	public static final String MONTHLY_CAP = ReferralGrant.MONTHLY_CAP;

	/** Rewarded, but the referrer got fewer (or no) days: {@link ReferralRules#LIFETIME_DAY_CAP} days in total. */
	public static final String LIFETIME_CAP = ReferralGrant.LIFETIME_CAP;

	/** Rewarded, but the referrer got no days: account too new or has not learned enough questions itself. */
	public static final String REFERRER_NOT_ELIGIBLE = "referrer_not_eligible";

	/** Expired: the friend did not verify and study enough within the window. */
	public static final String NOT_ACTIVATED = "not_activated";

	/** Rewarded, but the referrer got no days: their account is disabled. */
	public static final String REFERRER_INACTIVE = "referrer_inactive";

	private static final int CODE_ATTEMPTS = 5;

	private final ReferralRepository referrals;

	private final EntitlementService entitlements;

	private final UserService users;

	private final ReferralMails mails;

	private final ProgressLearning learning;

	/** The member's code, created on first use. */
	@Transactional
	public String codeFor(long userId) {
		Optional<String> existing = referrals.codeOf(userId);
		if (existing.isPresent()) {
			return existing.get();
		}
		for (int attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
			referrals.insertCode(userId, ReferralCode.generate());
			existing = referrals.codeOf(userId);
			if (existing.isPresent()) {
				return existing.get();
			}
		}
		throw new IllegalStateException("no free referral code after " + CODE_ATTEMPTS + " attempts");
	}

	@Transactional(readOnly = true)
	public ReferralStats statsOf(long userId) {
		return referrals.statsOf(userId);
	}

	@Transactional(readOnly = true)
	public ReferralOverview overview() {
		return referrals.overview(5);
	}

	/**
	 * A new account was created with a referral code. Unknown or malformed codes are ignored; self-referrals are stored
	 * as BLOCKED so they can never be paid later. @param deviceCode the referrer marker cookie of the browser (sr_rr),
	 * or null
	 * @return true when a referral row was stored
	 */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public boolean capture(long referredUserId, String rawCode, String deviceCode) {
		String code = ReferralCode.parse(rawCode);
		if (code == null) {
			return false;
		}
		Optional<Long> referrerId = referrals.ownerOf(code);
		if (referrerId.isEmpty() || referrerId.get() == referredUserId) {
			return false;
		}
		Optional<AppUser> referrer = users.findById(referrerId.get());
		Optional<AppUser> referred = users.findById(referredUserId);
		if (referrer.isEmpty() || referred.isEmpty()) {
			return false;
		}
		String reason = null;
		if (ReferralRules.sameMailbox(referrer.get().email(), referred.get().email())) {
			reason = SAME_EMAIL;
		}
		else if (code.equals(ReferralCode.parse(deviceCode))) {
			reason = SAME_DEVICE;
		}
		boolean stored = referrals.insert(referrerId.get(), referredUserId,
				reason == null ? ReferralStatus.PENDING : ReferralStatus.BLOCKED, reason);
		if (stored && reason != null) {
			log.info("referral of user {} by {} blocked: {}", referredUserId, referrerId.get(), reason);
		}
		return stored;
	}

	/** What {@link #settle} did with a referral. */
	public enum Outcome {

		/** No pending referral for this account (none, already paid, blocked or expired). */
		NONE,
		/** Still waiting for the friend to verify or study. */
		WAITING,
		/** Paid now. */
		REWARDED,
		/** The window passed without activation. */
		EXPIRED

	}

	/**
	 * The referred account is verified (email link, or Google at sign-up): remember it, then settle in case the friend
	 * already studied enough.
	 */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public Outcome verified(long referredUserId, Instant now) {
		referrals.markVerified(referredUserId);
		return settle(referredUserId, now);
	}

	/**
	 * Pays a pending referral once its friend is verified and studied enough ({@link ReferralRules#activated}) within
	 * {@link ReferralRules#WINDOW_DAYS} days of signing up; expires it after that. The friend gets
	 * {@link ReferralRules#REWARD_DAYS}; the referrer too when eligible and within the caps. Idempotent: only a PENDING
	 * referral moves, under a row lock, so a replayed event or a second job run does nothing.
	 */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public Outcome settle(long referredUserId, Instant now) {
		Optional<Pending> pending = referrals.lockPending(referredUserId);
		if (pending.isEmpty()) {
			return Outcome.NONE;
		}
		Pending referral = pending.get();
		Instant deadline = ReferralRules.deadline(referral.createdAt());
		Instant until = now.isBefore(deadline) ? now : deadline;
		AppUser referred = users.findById(referredUserId).orElse(null);
		boolean verifiedInTime = referral.verifiedAt() != null && !referral.verifiedAt().isAfter(deadline);
		if (referred != null && referred.isActive() && verifiedInTime
				&& ReferralRules.activated(referrals.serverLearning(referredUserId, referral.createdAt(), until))) {
			pay(referral, referred, now);
			return Outcome.REWARDED;
		}
		if (now.isAfter(deadline)) {
			referrals.markExpired(referral.id(), NOT_ACTIVATED);
			return Outcome.EXPIRED;
		}
		return Outcome.WAITING;
	}

	private void pay(Pending referral, AppUser referred, Instant now) {
		referrals.lockReferrer(referral.referrerId());
		AppUser referrer = users.findById(referral.referrerId()).orElse(null);
		ReferralGrant grant = grantFor(referrer, now);
		grantDays(referral.id(), referred, referrer, grant);
		referrals.markRewarded(referral.id(), grant.referrerDays(), grant.referredDays(), grant.limit());
	}

	/**
	 * What paying one more referral of {@code referrer} grants now: the friend always {@link ReferralRules#REWARD_DAYS};
	 * the referrer nothing when inactive or not eligible, else what the monthly and lifetime caps leave. The caller
	 * holds {@link ReferralRepository#lockReferrer} so the caps cannot race.
	 */
	public ReferralGrant grantFor(AppUser referrer, Instant now) {
		if (referrer == null || !referrer.isActive()) {
			return new ReferralGrant(ReferralRules.REWARD_DAYS, 0, REFERRER_INACTIVE);
		}
		if (!ReferralRules.referrerEligible(referrer.createdAt(), learning.questions(referrer.id()), now)) {
			return new ReferralGrant(ReferralRules.REWARD_DAYS, 0, REFERRER_NOT_ELIGIBLE);
		}
		ReferralStats stats = referrals.statsOf(referrer.id());
		int referrerDays = ReferralRules.referrerDays(stats.rewardsThisMonth(), stats.daysEarned());
		String limit = referrerDays == ReferralRules.REWARD_DAYS ? null
				: stats.rewardsThisMonth() >= ReferralRules.MONTH_REWARD_CAP ? MONTHLY_CAP : LIFETIME_CAP;
		return new ReferralGrant(ReferralRules.REWARD_DAYS, referrerDays, limit);
	}

	/** Grants the days of one paid referral (stacked Pro, source REFERRAL) and tells the referrer. */
	public void grantDays(long referralId, AppUser referred, AppUser referrer, ReferralGrant grant) {
		String note = "referral " + referralId;
		entitlements.grantDays(referred.id(), EntitlementSource.REFERRAL, grant.referredDays(), note);
		if (grant.referrerDays() > 0) {
			entitlements.grantDays(referrer.id(), EntitlementSource.REFERRAL, grant.referrerDays(), note);
			mails.referrerRewarded(referrer, referred, grant.referrerDays());
		}
	}

	/** Pending referrals after {@code afterId}, a page at a time (the referral job). */
	@Transactional(readOnly = true)
	public List<PendingRef> pendingAfter(long afterId, int limit) {
		return referrals.pendingAfter(afterId, limit);
	}

}
