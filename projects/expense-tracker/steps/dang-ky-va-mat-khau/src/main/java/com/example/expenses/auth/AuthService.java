package com.example.expenses.auth;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

import com.example.expenses.common.ConflictException;
import com.example.expenses.common.InvalidFieldException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    // BCrypt works on at most 72 bytes, and one Vietnamese letter can take 3 bytes.
    private static final int MAX_PASSWORD_BYTES = 72;

    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;

    public AuthService(AppUserRepository users, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    public UserResponse register(RegisterRequest request) {
        if (request.password().getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new InvalidFieldException("password", "is too long");
        }
        String email = normalize(request.email());
        if (users.existsByEmail(email)) {
            throw new ConflictException("This email is already registered");
        }
        AppUser user = users.save(new AppUser(email, passwordEncoder.encode(request.password())));
        log.info("Registered user {}", user.getId());
        return new UserResponse(user.getId(), user.getEmail());
    }

    private String normalize(String email) {
        return email.toLowerCase(Locale.ROOT);
    }
}
