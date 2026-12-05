package com.vinhnq.api.challenge.application;

import com.vinhnq.api.coderun.domain.ExerciseRunGraded;
import java.time.Clock;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Code challenges complete on the server: a graded run of today's exercise, right after the run's grade committed
 * (same request thread, so an impersonated session is still seen and skipped). Best effort: a failure is logged.
 */
@Slf4j
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ChallengeEventHandlers {

	private final DailyChallengeService challenges;

	private final Clock clock;

	@TransactionalEventListener
	public void on(ExerciseRunGraded event) {
		try {
			challenges.codeRun(event, clock.instant());
		}
		catch (RuntimeException ex) {
			log.warn("daily challenge not recorded for run of {} by user {}", event.exercise(), event.userId(), ex);
		}
	}

}
