package com.vinhnq.api.newsletter.domain;

/** A post in one language, as the web app lists it; {@code path} is site-relative, e.g. {@code /en/posts/x/}. */
public record PostCopy(String title, String description, String path) {
}
