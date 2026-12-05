package com.vinhnq.api.activation.application;

import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.activation.domain.Onboarding;
import com.vinhnq.api.activation.domain.OnboardingStep;
import com.vinhnq.api.activation.persistence.OnboardingRepository;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.Clock;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Checklist of a new member's first week: (a) learn one interview answer, (b) run the examples of an exercise, (c) play
 * a simulation to its last step. (a) and (b) are read from the real progress tables whenever the checklist is loaded;
 * (c) is reported by the simulator. A step is stored once, with a funnel event.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class OnboardingService {

	private final OnboardingRepository onboarding;

	private final FunnelService funnel;

	private final Clock clock = Clock.systemUTC();

	@Transactional
	public Onboarding state(long userId) {
		Instant now = clock.instant();
		OnboardingRepository.Row row = row(userId);
		Instant endsAt = row.createdAt().plus(Onboarding.WINDOW);
		if (!now.isBefore(endsAt) || row.dismissedAt() != null) {
			return of(row, false, endsAt);
		}
		onboarding.ensure(userId);
		if (row.answerAt() == null && onboarding.hasLearnedCard(userId)) {
			mark(userId, OnboardingStep.ANSWER, now);
		}
		if (row.codeAt() == null && onboarding.hasRunCode(userId)) {
			mark(userId, OnboardingStep.CODE, now);
		}
		return of(row(userId), true, endsAt);
	}

	/**
	 * The simulator reached the last step of a flow. Stored once, and only while the checklist is shown (first week, not
	 * dismissed), so long-time members never enter the onboarding funnel.
	 */
	@Transactional
	public Onboarding simulationDone(long userId) {
		Instant now = clock.instant();
		OnboardingRepository.Row row = row(userId);
		if (now.isBefore(row.createdAt().plus(Onboarding.WINDOW)) && row.dismissedAt() == null) {
			onboarding.ensure(userId);
			mark(userId, OnboardingStep.SIMULATION, now);
		}
		return state(userId);
	}

	@Transactional
	public void dismiss(long userId) {
		onboarding.ensure(userId);
		onboarding.dismiss(userId, clock.instant());
	}

	private void mark(long userId, OnboardingStep step, Instant now) {
		if (onboarding.mark(userId, step, now)) {
			funnel.record(userId, FunnelEvent.ONBOARDING_STEP, step.key());
			onboarding.completeIfDone(userId, now);
		}
	}

	private OnboardingRepository.Row row(long userId) {
		return onboarding.find(userId).orElseThrow(() -> new NotFoundException("No user " + userId));
	}

	private static Onboarding of(OnboardingRepository.Row row, boolean visible, Instant endsAt) {
		return new Onboarding(visible, row.answerAt() != null, row.codeAt() != null, row.simulationAt() != null,
				row.completedAt(), endsAt);
	}

}
