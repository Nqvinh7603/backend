# The tenant comes from a header the client controls

`X-Tenant-Id` is just a request header: a finance user of tenant 7 opens the browser dev tools, resends the call with `X-Tenant-Id: 9` and gets tenant 9's revenue and top customers. `hasRole('FINANCE')` only checks the role, not which tenant the role belongs to. The `/invoices` endpoint right above does it correctly with `user.tenantId()` from the verified token; the new endpoint bypasses that.

Fix: take the tenant from the authenticated principal, `@AuthenticationPrincipal TenantUser user` and `user.tenantId()`. If some users really work for several tenants, keep the header as a choice but check it against the tenants listed in the token, and return 403 when it is not one of them.
