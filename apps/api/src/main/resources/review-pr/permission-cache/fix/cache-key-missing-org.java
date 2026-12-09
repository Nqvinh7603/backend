// The key must contain every argument the result depends on.
@Cacheable(cacheNames = "permissions", key = "#userId + ':' + #orgId")
@Transactional(readOnly = true)
public Set<String> permissionsOf(long userId, long orgId) {
    return Set.copyOf(memberships.findPermissionCodes(userId, orgId));
}

// Evictions use the same key format.
static String permissionsKey(long userId, long orgId) {
    return userId + ":" + orgId;
}
