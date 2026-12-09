package com.example.comment;

public class CommentNotFoundException extends RuntimeException {

    public CommentNotFoundException(Long id) {
        super("Comment " + id + " not found");
    }
}
