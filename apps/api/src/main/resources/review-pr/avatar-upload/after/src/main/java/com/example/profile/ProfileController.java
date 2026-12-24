package com.example.profile;

import com.example.security.AppUser;
import jakarta.validation.Valid;
import java.io.IOException;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/me")
public class ProfileController {

    private final ProfileService profileService;
    private final AvatarService avatarService;

    public ProfileController(ProfileService profileService, AvatarService avatarService) {
        this.profileService = profileService;
        this.avatarService = avatarService;
    }

    @GetMapping
    public ProfileResponse get(@AuthenticationPrincipal AppUser user) {
        return profileService.get(user.id());
    }

    @PutMapping
    public ProfileResponse update(@AuthenticationPrincipal AppUser user, @Valid @RequestBody UpdateProfileRequest request) {
        return profileService.update(user.id(), request);
    }

    @PostMapping(path = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public AvatarResponse uploadAvatar(@AuthenticationPrincipal AppUser user,
                                       @RequestParam("file") MultipartFile file) throws IOException { //#ok-3
        return avatarService.replaceAvatar(user.id(), file); //#ok-4
    }
}
