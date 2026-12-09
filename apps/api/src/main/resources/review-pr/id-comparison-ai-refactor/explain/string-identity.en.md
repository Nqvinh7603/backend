# Role compared with `!=` instead of `equals`

`MODERATOR` is a literal from the string pool, while `user.role()` comes from `AppUserDetails`, read from the `role` column at login: a new `String` object. `!=` compares references, so it is always true, even when the role really is "MODERATOR". Moderators fall into `requireAuthor` and get 403 when deleting someone else's comment: spam and abusive comments can no longer be removed. A unit test that builds `new CurrentUser(1L, "MODERATOR")` from a literal still passes, because both sides are the same pooled object.

Fix: `MODERATOR.equals(user.role())` (null-safe), or better, an enum `Role`; for enums `==` is correct.
