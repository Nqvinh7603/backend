package com.example.auth;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.Random;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PasswordResetService {

    private static final Duration TOKEN_TTL = Duration.ofMinutes(30);
    private static final Random RANDOM = new Random(); //#weak-token

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final MailService mailService;

    public PasswordResetService(UserRepository userRepository, PasswordResetTokenRepository tokenRepository,
                                PasswordEncoder passwordEncoder, MailService mailService) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.mailService = mailService;
    }

    public boolean requestReset(String email) { //#+user-enumeration
        Optional<User> user = userRepository.findByEmailIgnoreCase(email); //#+user-enumeration
        if (user.isEmpty()) { //#+user-enumeration
            return false; //#+user-enumeration
        }
        String token = String.format("%06d", RANDOM.nextInt(1_000_000)); //#weak-token
        tokenRepository.save(new PasswordResetToken(token, user.get().getId(), Instant.now().plus(TOKEN_TTL))); //#weak-token
        mailService.sendPasswordReset(user.get().getEmail(), token);
        return true;
    }

    @Transactional
    public void resetPassword(String token, String newPassword) {
        PasswordResetToken resetToken = tokenRepository.findByToken(token) //#token-reusable
                .orElseThrow(InvalidResetTokenException::new); //#token-reusable
        User user = userRepository.findById(resetToken.getUserId())
                .orElseThrow(InvalidResetTokenException::new);
        user.changePassword(passwordEncoder.encode(newPassword)); //#token-reusable
    }
}
