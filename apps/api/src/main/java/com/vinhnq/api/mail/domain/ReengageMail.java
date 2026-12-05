package com.vinhnq.api.mail.domain;

/**
 * The one-time re-engagement mail of an inactive member.
 *
 * @param questionUrl absolute link to the hook question, already tagged with its {@code ?ref=}
 * @param pendingStep first onboarding step not done ({@code answer|code|simulation}), or null when all are done
 * @param trialUsesPerDay free Pro trial uses a member gets each day
 */
public record ReengageMail(String questionUrl, String pendingStep, int trialUsesPerDay) {
}
