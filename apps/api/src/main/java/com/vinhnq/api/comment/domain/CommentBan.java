package com.vinhnq.api.comment.domain;

import java.time.Instant;

public record CommentBan(long userId, String name, String email, String reason, Long bannedBy, Instant createdAt) {
}
