**Request changes.** The reset code can be guessed or predicted, and once issued it works forever, so any account can be taken over through this flow.

**Blocking**
- `PasswordResetService.java:15` and `:35` build the code from `java.util.Random` with 1,000,000 possible values; with no attempt limit it is brute-forced in about an hour, and `:36` stores it in plain text.
- `PasswordResetService.java:43` accepts any stored code without checking `expiresAt`, and `:47` changes the password without deleting it, so the code is reusable forever.

**Should fix**
- `AuthController.java:30` answers 202 for a registered email and 404 for an unknown one, which lets anyone check which emails have an account.

**What's good**
- The new password is hashed with the existing `PasswordEncoder`, and `ResetPasswordRequest` is validated with `@Valid`.
- `resetPassword` is one transaction, so the password update and the token handling can be made atomic.

**Tests to add**
- Reset with a code whose `expiresAt` is in the past, and with a code already used once: both must fail.
- `forgotPassword` returns the same status and body for a known and an unknown email.
