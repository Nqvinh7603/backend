# The cache key ignores the organisation, so permissions leak across orgs

`key = "#userId"` drops `orgId` from the key, so one user has one entry for all organisations. Alice is an admin in org 7 and a viewer in org 9. She opens org 7 first: the entry `42` now holds org 7's admin permissions. Every check in org 9 then reads the same entry, and `@orgAccess.can(9, 'project:delete')` returns true. Which org she visits first decides her rights everywhere, until the entry is evicted.

Fix: key on everything the result depends on: `key = "#userId + ':' + #orgId"` (or drop `key` and let the default `SimpleKey(userId, orgId)` do it). Evictions then need the same key, or `allEntries`, or a cache of `orgId -> permissions` per user. Add a test with one user in two orgs with different roles.
