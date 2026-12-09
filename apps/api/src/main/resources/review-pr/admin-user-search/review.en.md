**Request changes**: the search concatenates request strings into JPQL and returns the full `User` entity, so a search box on the admin page can read password hashes and reset tokens.

**Blocking**
- `UserSearchRepository.java:18-20`: `q` and `sort` go straight into the JPQL; `sort` alone is enough to extract any column character by character (boolean-based blind). `@PreAuthorize` does not make the query any safer.
- `AdminUserController.java:28`, `AdminUserService.java:26`: returns `List<User>`; the JSON includes `passwordHash` and `passwordResetToken`.

**Should fix**
- `UserSearchRepository.java:23`: no `setMaxResults`; a one-letter keyword loads most of the table, and `lower(...) like '%...%'` always scans it.

**What's good**
- The route lives in the controller that already has `@PreAuthorize("hasRole('ADMIN')")`, and `get` right next to it already uses `AdminUserResponse`, the pattern to follow.

**Tests to add**
- `sort=id * 0 + case when ... end` and `q=x' or 'a'<>'` must return 400 or no extra rows.
- Serialize the search response: no `passwordHash` or `passwordResetToken` field; searching "a" returns at most 50 rows.
