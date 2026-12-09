# The token chooses its own algorithm, including "none"

`verify` picks the algorithm from the token's own header, and `sign` maps `"none"` to an empty signature. An attacker base64url-encodes `{"alg":"none"}` and `{"sub":"1","roles":["ADMIN"],"exp":9999999999}`, joins them with dots and leaves the third part empty: `expected` is `""`, the signature part is `""`, they match, and the request runs as an admin. No secret needed, from any client. This is the classic `alg: none` attack.

Fix: the server decides the algorithm, never the token. Verify only with HS256 (the only algorithm `issue` produces) and reject any header whose `alg` is not exactly `HS256`. Better, drop the hand-written code and use Spring Security's resource server with `NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256)`, which also checks `exp` and `nbf`.
