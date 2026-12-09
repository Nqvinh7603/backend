Every request to the workspace API checks permissions with a 3-table join (membership, role, permission), 35% of all DB queries. This PR adds an `orgAccess` bean for `@PreAuthorize` and caches the result.

**Changes**
- `PermissionService.permissionsOf` is `@Cacheable` and returns an immutable `Set`, since the cached instance is shared by every caller.
- `OrgAccess.can(orgId, permission)` for `@PreAuthorize("@orgAccess.can(#orgId, 'project:write')")`; returns `false` when nobody is logged in.
- `MembershipService`: changing a role or removing a member evicts that user's cache entry, so no TTL is needed any more; dropped `expireAfterWrite` and raised `maximumSize` to make room.
- Reuses the existing Caffeine setup, no Redis needed: each of the 3 pods keeps its own cache, faster than a network hop.

**Testing**
- Called `GET /orgs/7/projects` 100 times: a single permission query.
- Unit tests for `MembershipService` with a mocked repository: `changeRole` stores the new role, `removeMember` deletes the membership.
