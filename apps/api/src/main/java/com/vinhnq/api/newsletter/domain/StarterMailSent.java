package com.vinhnq.api.newsletter.domain;

/**
 * The Day-1 or Day-3 "3 câu hôm nay" mail was queued for a new member (raised in the sending transaction).
 *
 * @param mail 1 or 3: days after the sign-up day (Vietnam time)
 */
public record StarterMailSent(long userId, int mail) {
}
