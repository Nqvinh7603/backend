package com.example.auth;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "app_user")
public class User {

    @Id
    private Long id;

    private String email;

    private String passwordHash;

    protected User() {
    }

    public Long getId() { return id; }
    public String getEmail() { return email; }

    public void changePassword(String newHash) {
        this.passwordHash = newHash;
    }
}
