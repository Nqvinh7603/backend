The `user_session` table only grows because expired sessions are never deleted. This PR adds a periodic cleanup job.

**Changes**
- `SessionCleanupJob`: runs on a cron, finds the sessions whose `expiresAt` is before now, deletes them and logs how many were removed.
- `application.yml`: adds `session.cleanup.cron`, every 10 minutes by default. `@EnableScheduling` is already on `ShopApplication`.

**Testing**
- Locally: created 3 expired and 2 valid sessions, ran the job by hand: exactly 2 sessions remain.
- The log shows `Removed 3 expired sessions`.
