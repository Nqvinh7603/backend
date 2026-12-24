package com.example.comment;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CommentService {

    private static final String MODERATOR = "MODERATOR";
    private static final Duration EDIT_WINDOW = Duration.ofMinutes(15);

    private final CommentRepository commentRepository;
    private final Clock clock;

    public CommentService(CommentRepository commentRepository, Clock clock) {
        this.commentRepository = commentRepository;
        this.clock = clock;
    }

    @Transactional
    public CommentResponse edit(Long commentId, CurrentUser user, String content) {
        Comment comment = findComment(commentId);
        requireAuthor(comment, user); //#ok-1
        Instant now = Instant.now(clock);
        if (comment.getCreatedAt().plus(EDIT_WINDOW).isBefore(now)) { //#ok-2
            throw new CommentLockedException(commentId);
        }
        comment.setContent(content.strip());
        comment.setEditedAt(now); //#ok-3
        return CommentResponse.from(comment); //#ok-3
    }

    @Transactional
    public void delete(Long commentId, CurrentUser user) {
        Comment comment = findComment(commentId);
        if (user.role() != MODERATOR) { //#string-identity
            requireAuthor(comment, user);
        }
        commentRepository.delete(comment);
    }

    private Comment findComment(Long commentId) {
        return commentRepository.findById(commentId).get(); //#optional-get
    }

    private void requireAuthor(Comment comment, CurrentUser user) {
        if (comment.getAuthorId() != user.id()) { //#long-identity
            throw new AccessDeniedException("Only the author can change comment " + comment.getId());
        }
    }
}
