# The exp claim is ignored, so tokens never expire

`issue` writes `exp = now + 15 minutes`, but `parse` returns the payload without comparing `exp` with the current time. A token copied from a log, a proxy or a shared laptop still works next month. Changing the password or deactivating the user does not help either, because the short TTL was the only thing limiting a leaked token.

Fix: after the signature check, reject the token when `Instant.now().getEpochSecond() >= payload.exp()` (allow at most 30 to 60 seconds of clock skew), and treat a missing `exp` as invalid. Inject a `Clock` so a test can move time past the 15 minutes.
