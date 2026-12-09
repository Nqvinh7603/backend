package com.example.auth;

public interface AuthService {

    TokenResponse login(String email, String password);
}
