package com.example.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {
}

record TokenResponse(String accessToken) {
}

record ForgotPasswordRequest(@NotBlank @Email String email) {
}

record ResetPasswordRequest(@NotBlank String token, @NotBlank @Size(min = 12, max = 128) String newPassword) {
}

class InvalidResetTokenException extends RuntimeException {

    InvalidResetTokenException() {
        super("Invalid or expired reset token");
    }
}
