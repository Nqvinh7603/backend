package com.vinhnq.api.user.domain;

/**
 * The owner of an account proved their email after sign-up: the verification link of a password account, or Google
 * linked to it. May be raised again for an account that was already verified; listeners must be idempotent.
 */
public record AccountVerified(long userId) {
}
