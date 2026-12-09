package com.example.access;

import org.springframework.cache.annotation.CacheEvict;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MembershipService {

    private final MembershipRepository memberships;

    public MembershipService(MembershipRepository memberships) {
        this.memberships = memberships;
    }

    @Transactional
    public void changeRole(long orgId, long userId, OrgRole role) {
        Membership membership = memberships.findByOrgIdAndUserId(orgId, userId)
                .orElseThrow(() -> new MembershipNotFoundException(orgId, userId));
        membership.changeRole(role);
        evictPermissions(userId); //#evict-self-invocation
    }

    @Transactional
    public void removeMember(long orgId, long userId) {
        Membership membership = memberships.findByOrgIdAndUserId(orgId, userId)
                .orElseThrow(() -> new MembershipNotFoundException(orgId, userId));
        memberships.delete(membership);
        evictPermissions(userId); //#evict-self-invocation
    }

    /** Drops the cached permissions so the next check reads the new role. */
    @CacheEvict(cacheNames = "permissions", key = "#userId") //#evict-self-invocation
    public void evictPermissions(long userId) {
        // The annotation does the work.
    }
}
