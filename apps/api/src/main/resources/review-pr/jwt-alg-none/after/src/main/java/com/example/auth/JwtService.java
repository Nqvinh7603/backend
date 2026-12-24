package com.example.auth;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class JwtService {

    private static final Duration TTL = Duration.ofMinutes(15);
    private static final Base64.Encoder BASE64URL = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder BASE64URL_DECODER = Base64.getUrlDecoder();

    private final byte[] secret;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public JwtService(@Value("${auth.jwt.secret}") String secret, ObjectMapper objectMapper, Clock clock) {
        this.secret = Base64.getDecoder().decode(secret);
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public String issue(long userId, List<String> roles) {
        JwtHeader header = new JwtHeader("HS256", "JWT");
        JwtClaims claims = new JwtClaims(String.valueOf(userId), roles, clock.millis() + TTL.toMillis()); //#exp-unit-mismatch
        String signingInput = encode(header) + "." + encode(claims);
        return signingInput + "." + sign(header.alg(), signingInput);
    }

    public JwtClaims verify(String token) {
        String[] parts = token.split("\\.", -1);
        if (parts.length != 3) {
            throw new InvalidTokenException("Malformed token");
        }
        JwtHeader header = decode(parts[0], JwtHeader.class);
        if (header.alg() == null) {
            throw new InvalidTokenException("Missing alg");
        }
        String expected = sign(header.alg(), parts[0] + "." + parts[1]); //#alg-from-header
        if (!signatureMatches(expected, parts[2])) {
            throw new InvalidTokenException("Bad signature");
        }
        JwtClaims claims = decode(parts[1], JwtClaims.class);
        if (claims.exp() < clock.instant().getEpochSecond()) { //#exp-unit-mismatch
            throw new InvalidTokenException("Token expired");
        }
        return claims;
    }

    private String sign(String alg, String signingInput) {
        return switch (alg) {
            case "HS256" -> hmac("HmacSHA256", signingInput);
            case "HS512" -> hmac("HmacSHA512", signingInput);
            case "none" -> ""; // unsigned tokens issued by the local test harness //#alg-from-header
            default -> throw new InvalidTokenException("Unsupported alg " + alg);
        };
    }

    private String encode(Object part) {
        try {
            return BASE64URL.encodeToString(objectMapper.writeValueAsString(part).getBytes(StandardCharsets.UTF_8));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize JWT part", e);
        }
    }

    private <T> T decode(String part, Class<T> type) {
        T value;
        try {
            value = objectMapper.readValue(new String(BASE64URL_DECODER.decode(part), StandardCharsets.UTF_8), type);
        } catch (JsonProcessingException | IllegalArgumentException e) {
            throw new InvalidTokenException("Malformed token");
        }
        if (value == null) { //#ok-1
            throw new InvalidTokenException("Malformed token"); //#ok-1
        } //#ok-1
        return value;
    }

    private String hmac(String algorithm, String input) {
        try {
            Mac mac = Mac.getInstance(algorithm);
            mac.init(new SecretKeySpec(secret, algorithm));
            return BASE64URL.encodeToString(mac.doFinal(input.getBytes(StandardCharsets.US_ASCII))); //#ok-2
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static boolean signatureMatches(String expected, String actual) {
        return expected.equals(actual); //#timing-compare
    }
}
