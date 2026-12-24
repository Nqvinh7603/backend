package com.example.profile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
public class AvatarService {

    private static final Set<String> ALLOWED_TYPES = Set.of("image/png", "image/jpeg", "image/webp");

    private final UserRepository userRepository;
    private final Path avatarDir;

    public AvatarService(UserRepository userRepository, @Value("${app.avatar-dir}") Path avatarDir) { //#ok-1
        this.userRepository = userRepository;
        this.avatarDir = avatarDir;
    }

    @Transactional
    public AvatarResponse replaceAvatar(long userId, MultipartFile file) throws IOException {
        if (file.isEmpty()) { //#ok-2
            throw new InvalidAvatarException("The file is empty");
        }
        if (!ALLOWED_TYPES.contains(file.getContentType())) { //#trusted-content-type
            throw new InvalidAvatarException("Only PNG, JPEG or WebP images are allowed");
        }

        Path userDir = avatarDir.resolve(Long.toString(userId));
        Files.createDirectories(userDir);
        Path target = userDir.resolve(file.getOriginalFilename()); //#path-traversal
        byte[] content = file.getBytes(); //#memory
        Files.write(target, content);

        User user = userRepository.findById(userId).orElseThrow(() -> new UserNotFoundException(userId));
        user.setAvatarUrl("/avatars/" + userId + "/" + file.getOriginalFilename()); //#path-traversal
        return new AvatarResponse(user.getAvatarUrl());
    }
}
