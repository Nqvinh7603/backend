# The User entity is returned as JSON

`search` returns `List<User>`. Jackson serializes every getter, so each result carries `passwordHash` and `passwordResetToken`. A leaked hash gets cracked offline; a live reset token takes over the account at once, nothing to crack. The admin screen needs five columns, and the `get` route right next to it already uses `AdminUserResponse`.

Returning entities also ties the API to the schema: a sensitive column added later leaks automatically, and lazy associations throw `LazyInitializationException` or fire extra queries during serialization.

Fix: return a DTO (`AdminUserResponse`) or a projection of the needed columns, mapped in the service while the transaction is open.
