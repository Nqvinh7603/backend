package com.vinhnq.api.user.domain;

/** A user who opted in to new-post emails; {@code locale} is {@code vi|en}. */
public record Subscriber(long userId, String email, String name, String locale) {
}
