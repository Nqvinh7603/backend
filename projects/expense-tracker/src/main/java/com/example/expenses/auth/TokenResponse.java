package com.example.expenses.auth;

import java.time.Instant;

public record TokenResponse(String token, Instant expiresAt) {
}
