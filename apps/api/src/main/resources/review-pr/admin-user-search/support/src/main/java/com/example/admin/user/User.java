package com.example.admin.user;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "app_user")
public class User {

    @Id
    private Long id;

    private String email;

    private String fullName;

    private String passwordHash;

    private String passwordResetToken;

    private String role;

    private Instant createdAt;

    public Long getId() { return id; }
    public String getEmail() { return email; }
    public String getFullName() { return fullName; }
    public String getPasswordHash() { return passwordHash; }
    public String getPasswordResetToken() { return passwordResetToken; }
    public String getRole() { return role; }
    public Instant getCreatedAt() { return createdAt; }
}
