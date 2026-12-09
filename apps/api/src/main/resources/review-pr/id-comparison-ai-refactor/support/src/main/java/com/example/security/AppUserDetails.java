package com.example.security;

public class AppUserDetails {

    private final Long id;
    private final String role;

    public AppUserDetails(Long id, String role) {
        this.id = id;
        this.role = role;
    }

    public Long getId() {
        return id;
    }

    public String getRole() {
        return role;
    }
}
