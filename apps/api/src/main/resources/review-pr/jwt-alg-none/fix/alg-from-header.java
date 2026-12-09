// The server fixes the algorithm; the token's header is only checked against it.
private static final String ALG = "HS256";
private static final String MAC_ALGORITHM = "HmacSHA256";

public JwtClaims verify(String token) {
    String[] parts = token.split("\\.", -1);
    if (parts.length != 3) {
        throw new InvalidTokenException("Malformed token");
    }
    JwtHeader header = decode(parts[0], JwtHeader.class);
    if (!ALG.equals(header.alg())) {          // rejects "none", "HS512", "RS256", null...
        throw new InvalidTokenException("Unexpected alg");
    }
    String expected = hmac(MAC_ALGORITHM, parts[0] + "." + parts[1]);
    if (!signatureMatches(expected, parts[2])) {
        throw new InvalidTokenException("Bad signature");
    }
    ...
}

// Simpler and safer: let Spring Security do it.
// @Bean JwtDecoder jwtDecoder() {
//     return NimbusJwtDecoder.withSecretKey(new SecretKeySpec(secret, "HmacSHA256"))
//             .macAlgorithm(MacAlgorithm.HS256).build();
// }
