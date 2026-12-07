package com.example.admin.user;

import java.time.Instant;

public record AdminUserResponse(long id, String email, String fullName, String role, Instant createdAt) {

    static AdminUserResponse from(User user) {
        return new AdminUserResponse(user.getId(), user.getEmail(), user.getFullName(), user.getRole(),
                user.getCreatedAt());
    }
}
