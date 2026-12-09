package com.example.auth;

public interface MailService {

    void sendPasswordReset(String email, String token);
}
