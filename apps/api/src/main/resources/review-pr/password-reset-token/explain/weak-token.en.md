# The reset code is short and predictable

A 6-digit code has only 1,000,000 values, and nothing limits attempts on `/password/reset`: a script at 200 requests per second tries them all in under 90 minutes. `java.util.Random` makes it worse: it is a linear congruential generator with a 48-bit state, so a few codes the attacker requests for their own account reveal the state and let them compute the next codes, including the victim's. Codes are also stored in plain text, so anyone who can read that table can reset any account.

Fix: generate at least 128 bits with `SecureRandom` (for example 32 bytes, Base64url) and send them in a link; store only the SHA-256 hash of the code and look it up by hash. If you keep a short code for phones, add strict attempt limits per account and per IP.
