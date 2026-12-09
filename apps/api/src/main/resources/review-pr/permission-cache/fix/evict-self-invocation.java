// MembershipService: publish an event instead of calling an annotated method on this.
@Transactional
public void removeMember(long orgId, long userId) {
    Membership membership = memberships.findByOrgIdAndUserId(orgId, userId)
            .orElseThrow(() -> new MembershipNotFoundException(orgId, userId));
    memberships.delete(membership);
    events.publishEvent(new MembershipChanged(orgId, userId));
}

// A separate bean: Spring calls it through its proxy, and only after the commit,
// so no reader can reload the old role between the evict and the commit.
@Component
class PermissionCacheInvalidator {

    private final CacheManager cacheManager;

    PermissionCacheInvalidator(CacheManager cacheManager) {
        this.cacheManager = cacheManager;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void on(MembershipChanged event) {
        cacheManager.getCache("permissions")
                .evict(PermissionService.permissionsKey(event.userId(), event.orgId()));
    }
}
