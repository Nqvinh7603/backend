package com.vinhnq.api.newsletter.domain;

/**
 * The one-time re-engagement mail was queued for a member (raised in the sending transaction).
 *
 * @param pendingStep first onboarding step the member had not done ({@code answer|code|simulation}), or {@code ""}
 */
public record ReengageSent(long userId, String pendingStep) {
}
