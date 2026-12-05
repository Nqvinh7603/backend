package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.pro.domain.TrialKind;
import com.vinhnq.api.pro.domain.TrialOutcome;
import com.vinhnq.api.pro.domain.TrialUsage;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Set;
import java.util.regex.Pattern;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Full text of a Pro post (05/12/2026). The web proxy asks right before it serves the whole post instead of the
 * teaser: Pro and staff read everything; a member without Pro spends one {@link TrialKind#POST} trial use per distinct
 * post and Vietnam day (reading it again that day is free); a {@code pro_only} post never opens with a trial.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class PostReadService {

	private static final Pattern SLUG = Pattern.compile("[a-z0-9][a-z0-9-]{0,119}");

	private final EntitlementService entitlements;

	private final TrialService trials;

	/**
	 * {@code peek}: only say whether the post is already open (Pro, or unlocked today), spending nothing. The proxy peeks
	 * on client-side navigations and prefetches, and spends a trial use only when the reader opens the page itself.
	 * @return {@link TrialOutcome#unlimited()} for Pro and staff, else the trial outcome (allowed)
	 * @throws ProException 403 pro_required when the post is pro_only, today's post trial is used up, or (peek) the post
	 *     is not unlocked today
	 */
	@Transactional
	public TrialOutcome read(long userId, Set<Permission> permissions, String post, boolean proOnly, boolean peek) {
		if (post == null || !SLUG.matcher(post).matches()) {
			throw new InvalidInputException("post must be a slug");
		}
		ProStatus status = entitlements.status(userId, permissions);
		if (status.bypass() || status.isPro()) {
			return TrialOutcome.unlimited();
		}
		if (proOnly) {
			throw ProException.proRequired();
		}
		if (peek) {
			if (!trials.unlockedToday(userId, TrialKind.POST, post)) {
				throw ProException.proRequired();
			}
			TrialUsage.Count count = trials.usage(userId).posts();
			return new TrialOutcome(true, false, count.used(), count.limit(), null);
		}
		TrialOutcome outcome = trials.use(userId, TrialKind.POST, post);
		if (!outcome.allowed()) {
			throw ProException.trialUsedUp();
		}
		return outcome;
	}

}
