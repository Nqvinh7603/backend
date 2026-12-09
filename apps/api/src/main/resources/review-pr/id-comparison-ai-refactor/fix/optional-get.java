private Comment findComment(Long commentId) {
    return commentRepository.findById(commentId)
            .orElseThrow(() -> new CommentNotFoundException(commentId)); // mapped to 404
}
