package com.example.comment;

import java.time.Instant;

public record CommentResponse(Long id, Long authorId, String content, Instant createdAt) {

    public static CommentResponse from(Comment comment) {
        return new CommentResponse(comment.getId(), comment.getAuthorId(), comment.getContent(), comment.getCreatedAt());
    }
}
