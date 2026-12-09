The API now accepts the JWT returned by `/api/auth/login` instead of HTTP Basic.

**Changes**
- `JwtService.parse`: splits the token into its 3 parts, reads the payload (`sub`, `roles`) and rejects malformed tokens or tokens without a subject.
- `JwtAuthFilter`: reads `Authorization: Bearer ...`, builds an `Authentication` with `ROLE_*` authorities and puts it in the `SecurityContext`. On a bad token it clears the context and the request continues unauthenticated.
- `SecurityConfig`: drops `httpBasic`, adds the filter before `UsernamePasswordAuthenticationFilter`, returns 401 when not signed in.
- `application.yml`: adds a default for `security.jwt.secret` so the app runs locally without setting an environment variable.

**Testing**
- Logged in, called `GET /api/orders` with the token: 200; without a token: 401.
- A regular user's token gets 403 on `/api/admin/users`.
