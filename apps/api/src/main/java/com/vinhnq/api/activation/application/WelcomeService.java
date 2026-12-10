package com.vinhnq.api.activation.application;

import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.activation.domain.Onboarding;
import com.vinhnq.api.activation.domain.StudyGoal;
import com.vinhnq.api.activation.domain.StudyLevel;
import com.vinhnq.api.activation.domain.Welcome;
import com.vinhnq.api.activation.persistence.OnboardingRepository;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.Impersonation;
import java.time.Clock;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The mandatory onboarding flow of a new account (/welcome/, 09/12/2026): level + goal, one key card, today's plan,
 * then on to the page the member was heading to. Every account created after V50 starts {@code required}; finishing or
 * skipping the flow ({@link #finish}) clears it, and so does the end of the first {@link Onboarding#WINDOW}. Accounts
 * from before V50 were marked onboarded by the migration and are never forced. The level is kept on the member's
 * onboarding row and reused for home picks and the Day-1 / Day-3 mails. Funnel events (welcome_shown, welcome_level,
 * onboarding_done) are skipped while the owner impersonates ({@link FunnelService#record}).
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class WelcomeService {

	private final OnboardingRepository onboarding;

	private final FunnelService funnel;

	private final Clock clock = Clock.systemUTC();

	@Transactional(readOnly = true)
	public Welcome state(long userId) {
		Instant now = clock.instant();
		OnboardingRepository.Row row = onboarding.find(userId)
			.orElseThrow(() -> new NotFoundException("No user " + userId));
		OnboardingRepository.WelcomeRow welcome = onboarding.welcome(userId)
			.orElse(new OnboardingRepository.WelcomeRow(null, null, null, null, null));
		boolean isNew = now.isBefore(row.createdAt().plus(Onboarding.WINDOW));
		boolean required = isNew && welcome.onboardedAt() == null && !Impersonation.active();
		return new Welcome(StudyLevel.ofKey(welcome.level()), StudyGoal.ofKey(welcome.goal()), welcome.welcomeAt(),
				welcome.onboardedAt(), isNew && welcome.welcomeAt() == null && welcome.level() == null, required);
	}

	/** Whether this member must go through the onboarding flow first (cheap: one indexed read). */
	@Transactional(readOnly = true)
	public boolean required(long userId) {
		return state(userId).required();
	}

	/** The page was opened: counts welcome_shown (once per member and day, like every funnel event). */
	@Transactional
	public Welcome shown(long userId) {
		Welcome state = state(userId);
		funnel.record(userId, FunnelEvent.WELCOME_SHOWN, "");
		return state;
	}

	/** Answer ({@code level} set) or skip ({@code level} null; an earlier answer stays). {@code goal} null keeps it. */
	@Transactional
	public Welcome answer(long userId, StudyLevel level, StudyGoal goal) {
		state(userId);
		onboarding.ensure(userId);
		onboarding.saveWelcome(userId, level == null ? null : level.key(), clock.instant());
		onboarding.saveGoal(userId, goal == null ? null : goal.key());
		if (level != null) {
			funnel.record(userId, FunnelEvent.WELCOME_LEVEL, level.key());
		}
		return state(userId);
	}

	/**
	 * The flow was finished ({@code skipped} false) or skipped with the small link: the member is no longer sent
	 * through it. Not stored while the owner impersonates, so a look at a member's account never onboards them.
	 */
	@Transactional
	public Welcome finish(long userId, boolean skipped) {
		state(userId);
		if (Impersonation.active()) {
			return state(userId);
		}
		onboarding.ensure(userId);
		Instant now = clock.instant();
		onboarding.saveWelcome(userId, null, now);
		if (onboarding.markOnboarded(userId, now)) {
			funnel.record(userId, FunnelEvent.ONBOARDING_DONE, skipped ? "skipped" : "done");
		}
		return state(userId);
	}

}
