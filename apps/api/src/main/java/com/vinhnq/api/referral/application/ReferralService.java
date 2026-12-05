package com.vinhnq.api.referral.application;

import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.referral.domain.ReferralCode;
import com.vinhnq.api.referral.domain.ReferralOverview;
import com.vinhnq.api.referral.domain.ReferralRules;
import com.vinhnq.api.referral.domain.ReferralStats;
import com.vinhnq.api.referral.domain.ReferralStatus;
import com.vinhnq.api.referral.persistence.ReferralRepository;
import com.vinhnq.api.referral.persistence.ReferralRepository.Pending;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Member referrals. {@link #capture} stores who referred a new account (from the sr_rf cookie of the sign-up request);
 * {@link #reward} pays both sides once that account is verified. Both run after the sign-up / verification transaction
 * committed, in their own transaction, so a referral problem never undoes an account.
 */
@Slf4j
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReferralService {

	/** Blocked: the new account uses the referrer's mailbox (case, +tag, Gmail dots). */
	public static final String SAME_EMAIL = "same_email";

	/** Blocked: signed up in a browser where the referrer opened their own invite page. */
	public static final String SAME_DEVICE = "same_device";

	/** Rewarded, but the referrer got fewer (or no) days: monthly cap. */
	public static final String MONTHLY_CAP = "monthly_cap";

	/** Rewarded, but the referrer got no days: their account is disabled. */
	public static final String REFERRER_INACTIVE = "referrer_inactive";

	private static final int CODE_ATTEMPTS = 5;

	private final ReferralRepository referrals;

	private final EntitlementService entitlements;

	private final UserService users;

	private final ReferralMails mails;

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

	/**
	 * The referred account is verified: +{@link ReferralRules#REWARD_DAYS} days Pro to it, and to the referrer within the
	 * monthly caps. Idempotent: only a PENDING referral pays, under a row lock, so a replayed event does nothing.
	 * @return true when this call paid the referral
	 */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public boolean reward(long referredUserId) {
		Optional<Pending> pending = referrals.lockPending(referredUserId);
		if (pending.isEmpty()) {
			return false;
		}
		Pending referral = pending.get();
		AppUser referred = users.findById(referredUserId).orElse(null);
		if (referred == null || !referred.isActive()) {
			return false;
		}
		referrals.lockReferrer(referral.referrerId());
		AppUser referrer = users.findById(referral.referrerId()).orElse(null);
		ReferralStats stats = referrals.statsOf(referral.referrerId());
		int referrerDays = ReferralRules.referrerDays(stats.rewardsThisMonth(), stats.daysThisMonth());
		String reason = referrerDays < ReferralRules.REWARD_DAYS ? MONTHLY_CAP : null;
		if (referrer == null || !referrer.isActive()) {
			referrerDays = 0;
			reason = REFERRER_INACTIVE;
		}
		String note = "referral " + referral.id();
		entitlements.grantDays(referredUserId, EntitlementSource.REFERRAL, ReferralRules.REWARD_DAYS, note);
		if (referrerDays > 0) {
			entitlements.grantDays(referral.referrerId(), EntitlementSource.REFERRAL, referrerDays, note);
		}
		referrals.markRewarded(referral.id(), referrerDays, ReferralRules.REWARD_DAYS, reason);
		if (referrerDays > 0) {
			mails.referrerRewarded(referrer, referred, referrerDays);
		}
		return true;
	}

}
