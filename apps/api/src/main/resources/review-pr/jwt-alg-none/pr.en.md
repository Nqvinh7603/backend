`POST /auth/login` already returns a JWT from `JwtService.issue` for the mobile app, but the API still only accepts HTTP Basic. This PR makes the API accept `Authorization: Bearer <jwt>` and drops HTTP Basic.

**Changes**
- `JwtService.verify`: splits the three parts, checks the HMAC signature using the header's `alg` (HS256 and HS512 are supported, so switching algorithms later needs no code change), then checks `exp`.
- No JWT library added: only the JDK's `javax.crypto.Mac`, fewer dependencies.
- `Clock` is injected so expiry can be tested.
- `JwtAuthenticationFilter` sets the `Authentication` with roles from the `roles` claim; a bad token gets a 401.

**Testing**
- Unit tests: a token from `issue` verifies; changing one character of the payload is rejected.
- Called `/admin/reports` with a regular user's token: 403; with an admin's: 200.
