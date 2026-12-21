package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.pro.domain.TrialKind;
import com.vinhnq.api.pro.domain.TrialOutcome;
import com.vinhnq.api.pro.domain.TrialUsage;
import com.vinhnq.api.shared.security.SessionUser;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Guard for Pro-only features (mock interview data, the code runner…): throws {@code 403 pro_required} unless the
 * user is Pro or staff with a bypass permission, or (the {@code …OrTrial} variants) still has a Pro trial use today.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ProAccess {

	private final EntitlementService entitlements;

	private final TrialService trials;

	public ProStatus requirePro(SessionUser principal) {
		if (principal == null) {
			throw new ProException(401, "unauthenticated", "Sign in required");
		}
		return requirePro(principal.id());
	}

	/** Same rule as {@link #requirePro(long)}, as a yes/no for responses that show what the member may do. */
	public boolean isPro(long userId) {
		return entitlements.status(userId).isPro();
	}

	/** The effective tier (Pro, Max, staff bypass, and whether Max-only questions are readable). */
	public ProStatus status(long userId) {
		return entitlements.status(userId);
	}

	public ProStatus requirePro(long userId) {
		ProStatus status = entitlements.status(userId);
		if (!status.isPro()) {
			throw ProException.proRequired();
		}
		return status;
	}

	/**
	 * Pro passes; a member without Pro spends one trial use of {@code kind} on {@code item} (free when already unlocked
	 * today). @throws ProException 403 pro_required once today's trial of that kind is used up
	 */
	public TrialOutcome requireProOrTrial(SessionUser principal, TrialKind kind, String item) {
		if (principal == null) {
			throw new ProException(401, "unauthenticated", "Sign in required");
		}
		if (isPro(principal.id())) {
			return TrialOutcome.unlimited();
		}
		TrialOutcome outcome = trials.use(principal.id(), kind, item);
		if (!outcome.allowed()) {
			throw ProException.trialUsedUp();
		}
		return outcome;
	}

	/** Pro, or {@code item} was unlocked by a trial use today or yesterday (polling a run). Spends nothing. */
	public void requireProOrUnlocked(SessionUser principal, TrialKind kind, String item) {
		if (principal == null) {
			throw new ProException(401, "unauthenticated", "Sign in required");
		}
		if (!isPro(principal.id()) && !trials.unlocked(principal.id(), kind, item)) {
			throw ProException.proRequired();
		}
	}

	/** Today's trial of a member without Pro; null for Pro and staff (no trial applies). */
	public TrialUsage trial(long userId) {
		return isPro(userId) ? null : trials.usage(userId);
	}

	/** Whether a member without Pro already unlocked {@code item} today. */
	public boolean unlockedToday(long userId, TrialKind kind, String item) {
		return trials.unlockedToday(userId, kind, item);
	}

}
