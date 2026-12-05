package com.vinhnq.api.activation.domain;

import java.time.Instant;

/**
 * The welcome step of a member: the level they study for (null = not answered) and when they answered or skipped it.
 * {@code pending}: a new member (first {@link Onboarding#WINDOW}) who has not answered nor skipped yet.
 */
public record Welcome(StudyLevel level, Instant welcomeAt, boolean pending) {
}
