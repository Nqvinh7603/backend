# The cache key is the month only, so tenants share one entry

`@Cacheable(key = "#month")` stores the summary under `revenue-summary::2026-10` whatever `tenantId` was passed. Tenant 7 opens October first; the entry now holds tenant 7's revenue and customers. When tenant 9 asks for October, Spring returns the cached value without calling the method, so tenant 9 sees tenant 7's numbers, and keeps seeing them until the entry is evicted. Fixing the tenant source in the controller does not help: the key ignores the tenant either way.

Fix: put the tenant in the key, `key = "#tenantId + ':' + #month"`, or drop `key` so Spring builds it from all arguments. Evict the existing `revenue-summary` entries when deploying the fix.
