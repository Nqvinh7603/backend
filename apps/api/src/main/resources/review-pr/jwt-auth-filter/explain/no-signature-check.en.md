# The signature is never verified

`parse` Base64-decodes the payload and trusts it, but never looks at `parts[2]`. Base64 is encoding, not protection: anyone can write `{"sub":"admin","roles":["ADMIN"]}`, encode it, append any third part such as `x`, and send it. The filter sets an ADMIN `Authentication`, so `/api/admin/**` is open to the whole internet. The secret and `hmac` exist only to sign; nothing checks them.

Fix: recompute `hmac(parts[0] + "." + parts[1])` and compare it with the decoded `parts[2]` using `MessageDigest.isEqual` (constant time), and require the header to be exactly HS256 before reading any claim. Better still, use a tested library: Spring Security's `NimbusJwtDecoder.withSecretKey(...)` with `oauth2ResourceServer().jwt()` does signature, algorithm and `exp` checks for you.
