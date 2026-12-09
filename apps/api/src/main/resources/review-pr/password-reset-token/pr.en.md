Adds the forgot-password flow: the user enters an email, receives a 6-digit code, then sets a new password with that code.

**Changes**
- `POST /api/auth/password/forgot`: creates a 6-digit code valid for 30 minutes, stores it in `password_reset_token` and emails it. An unregistered email gets 404 so users know they mistyped.
- `POST /api/auth/password/reset`: looks up the code, hashes the new password with `PasswordEncoder` and updates the user in one transaction.
- A 6-digit code instead of a long link, so it is easy to type on a phone.

**Testing**
- Unit test: a known email sends exactly 1 mail; an unknown email returns `false`.
- Resetting with the right code lets the user log in with the new password; a wrong code throws `InvalidResetTokenException`.
