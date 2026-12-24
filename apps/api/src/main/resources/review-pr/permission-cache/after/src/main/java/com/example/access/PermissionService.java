package com.example.access;

import java.util.Set;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PermissionService {

    private final MembershipRepository memberships;

    public PermissionService(MembershipRepository memberships) {
        this.memberships = memberships;
    }

    /** Permission codes the user holds in an organisation, e.g. "project:write". */
    @Cacheable(cacheNames = "permissions", key = "#userId") //#cache-key-missing-org
    @Transactional(readOnly = true)
    public Set<String> permissionsOf(long userId, long orgId) {
        // Immutable copy: the cached instance is shared by every caller. //#ok-1
        return Set.copyOf(memberships.findPermissionCodes(userId, orgId)); //#ok-1
    }
}
