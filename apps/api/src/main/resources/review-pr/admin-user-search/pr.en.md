Adds a user search box to the admin page: search by email or full name, case-insensitive, sorted by the column the user picks.

**Changes**
- `UserSearchRepository`: a dynamic JPQL query built from the keyword and the sort column.
- `AdminUserService.search` and the route `GET /api/admin/users/search?q=&sort=`.
- The route lives in the existing admin controller, so `@PreAuthorize("hasRole('ADMIN')")` already protects it.

**Testing**
- Searching "nguyen" returns 3 people in the sample data; `sort=email` orders correctly.
