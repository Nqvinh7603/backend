@Transactional
public void resetPassword(String token, String newPassword) {
    PasswordResetToken resetToken = tokenRepository.findByToken(sha256(token))
            .orElseThrow(InvalidResetTokenException::new);
    if (!resetToken.getExpiresAt().isAfter(Instant.now())) {
        throw new InvalidResetTokenException(); // expired codes are purged by a cleanup job
    }
    User user = userRepository.findById(resetToken.getUserId())
            .orElseThrow(InvalidResetTokenException::new);
    user.changePassword(passwordEncoder.encode(newPassword));

    // Single use: this code and any other outstanding code of the user die with the password change.
    tokenRepository.deleteByUserId(user.getId());
    sessionService.revokeAll(user.getId());
}
