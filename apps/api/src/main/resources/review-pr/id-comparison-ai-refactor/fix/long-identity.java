private void requireAuthor(Comment comment, CurrentUser user) {
    // Long is an object: compare values. The Long cache only covers -128..127.
    if (!Objects.equals(comment.getAuthorId(), user.id())) {
        throw new AccessDeniedException("Only the author can change comment " + comment.getId());
    }
}

// Test with realistic ids: author 1000 edits their own comment -> 200.
