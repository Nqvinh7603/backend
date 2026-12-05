package com.vinhnq.api.user.domain;

/**
 * A new account was created (in the creating transaction): a first Google sign-in ({@code verified} when Google
 * vouches for the email) or a password sign-up (not verified until the emailed link is opened, see
 * {@link AccountVerified}).
 */
public record AccountCreated(long userId, boolean verified) {
}
