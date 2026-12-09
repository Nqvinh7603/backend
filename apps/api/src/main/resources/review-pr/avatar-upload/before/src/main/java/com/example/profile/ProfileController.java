package com.example.profile;

import com.example.security.AppUser;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me")
public class ProfileController {

    private final ProfileService profileService;

    public ProfileController(ProfileService profileService) {
        this.profileService = profileService;
    }

    @GetMapping
    public ProfileResponse get(@AuthenticationPrincipal AppUser user) {
        return profileService.get(user.id());
    }

    @PutMapping
    public ProfileResponse update(@AuthenticationPrincipal AppUser user, @Valid @RequestBody UpdateProfileRequest request) {
        return profileService.update(user.id(), request);
    }
}
