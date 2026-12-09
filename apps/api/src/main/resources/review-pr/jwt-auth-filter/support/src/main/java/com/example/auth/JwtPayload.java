package com.example.auth;

import java.util.List;

public record JwtPayload(String sub, List<String> roles, long iat, long exp) {

    public JwtPayload {
        roles = roles == null ? List.of() : List.copyOf(roles);
    }
}
