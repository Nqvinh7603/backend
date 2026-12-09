# The code never expires and can be used again

`requestReset` stores an expiry 30 minutes ahead, but `resetPassword` only checks that the code exists: it never compares `expiresAt` with now and never deletes the code. A reset email found months later in a shared mailbox, a forwarded thread or a mail archive still changes the password, even after the owner already used it. Codes also pile up, so each extra "forgot password" request adds one more valid code for an attacker to guess.

Fix: in `resetPassword`, reject the code when `expiresAt` is in the past, and delete it (or mark it used) in the same transaction that changes the password. Also delete the user's other outstanding codes, and revoke their sessions so a thief who is already logged in is kicked out.
