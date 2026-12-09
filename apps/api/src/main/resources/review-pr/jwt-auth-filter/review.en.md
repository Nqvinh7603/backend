**Request changes.** The filter trusts a token whose signature is never checked, so anyone can log in as any user, including an admin.

**Blocking**
- `JwtService.java:45` decodes the payload and returns its claims without verifying `parts[2]`: a hand-written `{"sub":"admin","roles":["ADMIN"]}` passes.

**Should fix**
- `JwtService.java:53` returns the payload without checking `exp`, so a leaked token works forever.
- `application.yml:11` ships a real signing secret as the default; an environment that forgets `JWT_SECRET` starts with a key everyone in the repo knows.

**What's good**
- The filter builds a fresh `SecurityContext`, clears it on a bad token and lets authorization decide, and it is wired into the security chain only (not a `@Component`, so it does not also run as a servlet filter).
- The 401 entry point replaces the default 403 for anonymous calls.

**Tests to add**
- A token with a tampered payload or a garbage signature gets 401 on `/api/orders`, and an admin claim forged that way gets nothing.
- A token issued 16 minutes ago (fixed `Clock`) is rejected.
