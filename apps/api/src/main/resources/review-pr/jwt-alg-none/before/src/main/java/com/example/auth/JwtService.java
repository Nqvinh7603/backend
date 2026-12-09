package com.example.auth;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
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

    private final byte[] secret;
    private final ObjectMapper objectMapper;

    public JwtService(@Value("${auth.jwt.secret}") String secret, ObjectMapper objectMapper) {
        this.secret = Base64.getDecoder().decode(secret);
        this.objectMapper = objectMapper;
    }

    public String issue(long userId, List<String> roles) {
        JwtHeader header = new JwtHeader("HS256", "JWT");
        JwtClaims claims = new JwtClaims(String.valueOf(userId), roles, System.currentTimeMillis() + TTL.toMillis());
        String signingInput = encode(header) + "." + encode(claims);
        return signingInput + "." + hmacSha256(signingInput);
    }

    private String encode(Object part) {
        try {
            return BASE64URL.encodeToString(objectMapper.writeValueAsString(part).getBytes(StandardCharsets.UTF_8));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize JWT part", e);
        }
    }

    private String hmacSha256(String input) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return BASE64URL.encodeToString(mac.doFinal(input.getBytes(StandardCharsets.US_ASCII)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
