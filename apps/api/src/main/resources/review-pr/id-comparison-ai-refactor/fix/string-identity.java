public enum Role { USER, MODERATOR, ADMIN }

public record CurrentUser(Long id, Role role) { }

@Transactional
public void delete(Long commentId, CurrentUser user) {
    Comment comment = findComment(commentId);
    // Enum constants are singletons, so == is correct here.
    // With a String role it would be: if (!"MODERATOR".equals(user.role()))
    if (user.role() != Role.MODERATOR) {
        requireAuthor(comment, user);
    }
    commentRepository.delete(comment);
}
