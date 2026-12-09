**Request changes.** The cache cuts queries as promised, but it now decides authorisation wrongly: permissions leak between organisations, and revoking access does not take effect.

**Blocking**
- `PermissionService.java:18`: `key = "#userId"` omits `orgId`; whichever org a user opens first decides their permissions in every org.
- `MembershipService.java:21`, `:29` and `:33`: `evictPermissions` is called on `this`, so `@CacheEvict` never runs; a removed member keeps access indefinitely.

**Should fix**
- `application.yml:11`: Caffeine is per pod and `expireAfterWrite` was removed; an evict reaches one pod of 3, the other copies never expire, and `countries`/`plans` lost their TTL too.

**What's good**
- `Set.copyOf` returns an immutable set, so no caller can mutate the shared cached instance.
- `OrgAccess.can` fails closed when there is no authenticated `AppUser`.

**Tests to add**
- `@SpringBootTest` with the real cache: user in org 7 as admin and org 9 as viewer, check org 7 then org 9; expect `can(9, "project:delete")` to be false.
- Remove a member, then call `can` again through the bean: expect false.
