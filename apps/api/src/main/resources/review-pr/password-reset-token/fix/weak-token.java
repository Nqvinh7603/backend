private static final SecureRandom RANDOM = new SecureRandom();

public void requestReset(String email) {
    userRepository.findByEmailIgnoreCase(email).ifPresent(user -> {
        byte[] bytes = new byte[32]; // 256 bits: cannot be guessed or predicted
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        // Store only the hash: a leaked table does not give working reset links.
        tokenRepository.save(new PasswordResetToken(sha256(token), user.getId(), Instant.now().plus(TOKEN_TTL)));
        mailService.sendPasswordReset(user.getEmail(), token); // link: /reset?token=...
    });
}

private static String sha256(String value) {
    try {
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(hash);
    } catch (NoSuchAlgorithmException e) {
        throw new IllegalStateException(e);
    }
}
