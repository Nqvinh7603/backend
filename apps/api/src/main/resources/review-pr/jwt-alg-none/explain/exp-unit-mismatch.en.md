# exp is written in milliseconds but checked in seconds, so tokens never expire

`issue` sets `exp` to `clock.millis() + 15 min`, about `1.78e12`. `verify` compares it with `getEpochSecond()`, about `1.78e9`. The millisecond value is always a thousand times larger, so the "Token expired" branch can never run: every token ever issued stays valid for tens of thousands of years. A token leaked from a log or a lost phone works forever, and taking a role away from someone changes nothing until the secret is rotated, which logs everyone out.

Fix: follow RFC 7519, where `exp` is a NumericDate in seconds. Issue `clock.instant().plus(TTL).getEpochSecond()` and keep the comparison in seconds, with a small leeway (30 to 60 s) for clock skew. Add a test that issues a token, moves a fixed `Clock` 16 minutes ahead and expects rejection.
