package com.example.comment;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CommentService {

    private final CommentRepository commentRepository;

    public CommentService(CommentRepository commentRepository) {
        this.commentRepository = commentRepository;
    }

    @Transactional
    public CommentResponse edit(Long commentId, Long currentUserId, String content) {
        Comment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new CommentNotFoundException(commentId));
        if (!comment.getAuthorId().equals(currentUserId)) {
            throw new AccessDeniedException("Only the author can edit comment " + commentId);
        }
        comment.setContent(content);
        return CommentResponse.from(comment);
    }

    @Transactional
    public void delete(Long commentId, Long currentUserId, boolean moderator) {
        Comment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new CommentNotFoundException(commentId));
        if (!moderator && !comment.getAuthorId().equals(currentUserId)) {
            throw new AccessDeniedException("Only the author or a moderator can delete comment " + commentId);
        }
        commentRepository.delete(comment);
    }
}
