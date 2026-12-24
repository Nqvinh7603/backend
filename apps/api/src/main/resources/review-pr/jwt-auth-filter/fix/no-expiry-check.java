private static final long CLOCK_SKEW_SECONDS = 30;

private final Clock clock; // injected, so a test can move time forward

public JwtPayload parse(String token) {
    JwtPayload payload = verifySignatureAndRead(token);
    if (payload == null || payload.sub() == null || payload.sub().isBlank()) {
        throw new InvalidTokenException("Token has no subject");
    }
    long now = clock.instant().getEpochSecond();
    if (payload.exp() == 0 || now >= payload.exp() + CLOCK_SKEW_SECONDS) {
        throw new InvalidTokenException("Token expired");
    }
    return payload;
}
