package com.vinhnq.api.activation.domain;

import java.time.Instant;

/**
 * The onboarding flow of a member: level and goal (null = not answered), when the level was answered or skipped, and
 * when the flow was finished or skipped ({@code onboardedAt}). {@code pending}: a new member (first
 * {@link Onboarding#WINDOW}) who has not answered the level yet. {@code required}: a new member who has neither finished
 * nor skipped the flow; the web sends them through it before anything else (never while the owner impersonates).
 */
public record Welcome(StudyLevel level, StudyGoal goal, Instant welcomeAt, Instant onboardedAt, boolean pending,
		boolean required) {
}
