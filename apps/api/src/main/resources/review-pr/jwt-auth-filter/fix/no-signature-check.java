public JwtPayload parse(String token) {
    String[] parts = token.split("\\.");
    if (parts.length != 3) {
        throw new InvalidTokenException("Token must have 3 parts");
    }
    try {
        // Only HS256 is accepted: the alg is fixed by the server, never read from the token.
        if (!HEADER.equals(new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8))) {
            throw new InvalidTokenException("Unsupported header");
        }
        byte[] expected = hmac(parts[0] + "." + parts[1]);
        byte[] actual = Base64.getUrlDecoder().decode(parts[2]);
        if (!MessageDigest.isEqual(expected, actual)) { // constant-time comparison
            throw new InvalidTokenException("Bad signature");
        }
        String json = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
        return objectMapper.readValue(json, JwtPayload.class); // claims are trusted only now
    } catch (IllegalArgumentException | JsonProcessingException e) {
        throw new InvalidTokenException("Malformed token");
    }
}

// Simpler and safer: let Spring Security do it.
// http.oauth2ResourceServer(o -> o.jwt(j -> j.decoder(NimbusJwtDecoder.withSecretKey(key).build())));
