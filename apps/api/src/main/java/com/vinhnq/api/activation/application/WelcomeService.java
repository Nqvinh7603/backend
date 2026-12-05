package com.vinhnq.api.activation.application;

import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.activation.domain.Onboarding;
import com.vinhnq.api.activation.domain.StudyLevel;
import com.vinhnq.api.activation.domain.Welcome;
import com.vinhnq.api.activation.persistence.OnboardingRepository;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.Clock;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The welcome step a new member sees once after sign-up (/welcome/): "which level are you preparing for?", then three
 * starter links for that level (picked by the web). The level is kept on the member's onboarding row and reused for
 * home recommendations. Funnel events (welcome_shown, welcome_level) are skipped while the owner impersonates
 * ({@link FunnelService#record}).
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
			.orElse(new OnboardingRepository.WelcomeRow(null, null));
		boolean isNew = now.isBefore(row.createdAt().plus(Onboarding.WINDOW));
		return new Welcome(StudyLevel.ofKey(welcome.level()), welcome.welcomeAt(),
				isNew && welcome.welcomeAt() == null && welcome.level() == null);
	}

	/** The page was opened: counts welcome_shown (once per member and day, like every funnel event). */
	@Transactional
	public Welcome shown(long userId) {
		Welcome state = state(userId);
		funnel.record(userId, FunnelEvent.WELCOME_SHOWN, "");
		return state;
	}

	/** Answer ({@code level} set) or skip ({@code level} null; an earlier answer stays). */
	@Transactional
	public Welcome answer(long userId, StudyLevel level) {
		state(userId);
		onboarding.ensure(userId);
		onboarding.saveWelcome(userId, level == null ? null : level.key(), clock.instant());
		if (level != null) {
			funnel.record(userId, FunnelEvent.WELCOME_LEVEL, level.key());
		}
		return state(userId);
	}

}
