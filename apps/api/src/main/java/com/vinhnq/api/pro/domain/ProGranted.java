package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * An admin gave a member Pro and it changed their access (published in that transaction). {@code expiresAt} is the end
 * of their Pro after the grant (null = no end).
 */
public record ProGranted(long userId, Instant expiresAt) {
}
