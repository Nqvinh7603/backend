private static final Duration CLOCK_SKEW = Duration.ofSeconds(30);

public String issue(long userId, List<String> roles) {
    JwtHeader header = new JwtHeader("HS256", "JWT");
    // RFC 7519: exp is a NumericDate, seconds since the epoch.
    long exp = clock.instant().plus(TTL).getEpochSecond();
    JwtClaims claims = new JwtClaims(String.valueOf(userId), roles, exp);
    String signingInput = encode(header) + "." + encode(claims);
    return signingInput + "." + hmac("HmacSHA256", signingInput);
}

// in verify: both sides in seconds now
long now = clock.instant().getEpochSecond();
if (claims.exp() + CLOCK_SKEW.toSeconds() < now) {
    throw new InvalidTokenException("Token expired");
}

// Test: issue with a fixed Clock, advance it 16 minutes, expect InvalidTokenException.
