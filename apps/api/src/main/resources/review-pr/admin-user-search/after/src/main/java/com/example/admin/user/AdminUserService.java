package com.example.admin.user;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminUserService {

    private final UserRepository userRepository;
    private final UserSearchRepository userSearchRepository;

    public AdminUserService(UserRepository userRepository, UserSearchRepository userSearchRepository) {
        this.userRepository = userRepository;
        this.userSearchRepository = userSearchRepository;
    }

    @Transactional(readOnly = true)
    public AdminUserResponse get(long id) {
        return userRepository.findById(id)
                .map(AdminUserResponse::from)
                .orElseThrow(() -> new UserNotFoundException(id));
    }

    @Transactional(readOnly = true)
    public List<User> search(String keyword, String sortBy) { //#entity-leak
        return userSearchRepository.search(keyword, sortBy);
    }
}
