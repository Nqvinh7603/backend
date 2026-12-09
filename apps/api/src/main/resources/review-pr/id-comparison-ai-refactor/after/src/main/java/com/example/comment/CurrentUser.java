package com.example.comment;

import com.example.security.AppUserDetails;
import org.springframework.security.core.Authentication;

/** The signed-in user, resolved once in the controller and passed down to services. */
public record CurrentUser(Long id, String role) {

    public static CurrentUser from(Authentication authentication) {
        AppUserDetails principal = (AppUserDetails) authentication.getPrincipal();
        return new CurrentUser(principal.getId(), principal.getRole());
    }
}
