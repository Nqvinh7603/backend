package com.example.access;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * Org-level permission checks for method security:
 * {@code @PreAuthorize("@orgAccess.can(#orgId, 'project:write')")}.
 */
@Component("orgAccess")
public class OrgAccess {

    private final PermissionService permissionService;

    public OrgAccess(PermissionService permissionService) {
        this.permissionService = permissionService;
    }

    public boolean can(long orgId, String permission) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof AppUser user)) { //#ok-2
            return false; //#ok-2
        } //#ok-2
        return permissionService.permissionsOf(user.id(), orgId).contains(permission); //#ok-3
    }
}
