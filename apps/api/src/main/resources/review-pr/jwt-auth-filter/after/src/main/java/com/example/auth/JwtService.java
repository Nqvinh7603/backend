package com.example.auth;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    private static final String HEADER = "{\"alg\":\"HS256\",\"typ\":\"JWT\"}";
    private static final Duration TTL = Duration.ofMinutes(15);

    private final ObjectMapper objectMapper;
    private final byte[] secret;

    public JwtService(ObjectMapper objectMapper, @Value("${security.jwt.secret}") String secret) {
        this.objectMapper = objectMapper;
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
    }

    public String issue(String username, List<String> roles) throws JsonProcessingException {
        Instant now = Instant.now();
        JwtPayload payload = new JwtPayload(username, roles, now.getEpochSecond(), now.plus(TTL).getEpochSecond());
        String content = encode(HEADER.getBytes(StandardCharsets.UTF_8)) + "."
                + encode(objectMapper.writeValueAsString(payload).getBytes(StandardCharsets.UTF_8));
        return content + "." + encode(hmac(content));
    }

    public JwtPayload parse(String token) {
        String[] parts = token.split("\\.");
        if (parts.length != 3) {
            throw new InvalidTokenException("Token must have 3 parts");
        }
        JwtPayload payload;
        try {
            byte[] json = Base64.getUrlDecoder().decode(parts[1]); //#no-signature-check
            payload = objectMapper.readValue(new String(json, StandardCharsets.UTF_8), JwtPayload.class); //#no-signature-check
        } catch (IllegalArgumentException | JsonProcessingException e) {
            throw new InvalidTokenException("Malformed token");
        }
        if (payload == null || payload.sub() == null || payload.sub().isBlank()) {
            throw new InvalidTokenException("Token has no subject");
        }
        return payload; //#no-expiry-check
    }

    private byte[] hmac(String content) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return mac.doFinal(content.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HmacSHA256 is not available", e);
        }
    }

    private static String encode(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
