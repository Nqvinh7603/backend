package com.example.comment;

public class CommentLockedException extends RuntimeException {

    public CommentLockedException(Long id) {
        super("Comment " + id + " can no longer be edited");
    }
}
