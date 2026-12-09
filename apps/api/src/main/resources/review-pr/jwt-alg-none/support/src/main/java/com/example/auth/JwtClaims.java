package com.example.auth;

import java.util.List;

public record JwtClaims(String sub, List<String> roles, long exp) {

    public JwtClaims {
        roles = roles == null ? List.of() : List.copyOf(roles);
    }
}
