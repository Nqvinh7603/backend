package com.example.admin.user;

import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/users")
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserController {

    private final AdminUserService adminUserService;

    public AdminUserController(AdminUserService adminUserService) {
        this.adminUserService = adminUserService;
    }

    @GetMapping("/{id}")
    public AdminUserResponse get(@PathVariable long id) { //#ok-3
        return adminUserService.get(id); //#ok-3
    } //#ok-3

    @GetMapping("/search")
    public List<User> search(@RequestParam String q, //#entity-leak
                             @RequestParam(defaultValue = "createdAt") String sort) {
        return adminUserService.search(q, sort);
    }
}
