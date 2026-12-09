# Local wall-clock time is treated as UTC

`LocalDateTime.now()` is the wall-clock time in the JVM's default zone, and `toInstant(ZoneOffset.UTC)` pretends that time is UTC. On a server in Vietnam (UTC+7) at 14:00 local, the real instant is 07:00Z but `now` becomes 14:00Z, seven hours in the future. Every session that expires in the next 7 hours is deleted, so users are logged out early. Only a JVM that happens to run in UTC hides the bug, and a laptop or a server with `TZ=Asia/Ho_Chi_Minh` shows it.

Fix: an expiry check needs an instant, not a wall-clock time: `Instant now = clock.instant()` (inject `Clock`, or `Instant.now()`). Keep `LocalDateTime` for what users see, never for comparing with stored `Instant` values.
