# Nobody checks that the sending wallet belongs to the caller

`fromWalletId` comes straight from the request, and `transfer` never receives the current user, so there is nothing to compare against. Any signed-in user can send someone else's `fromWalletId` and move their money into their own wallet. This is IDOR (Broken Object Level Authorization, item 1 of the OWASP API Top 10): authentication is fine, per-object authorization is missing.

Fix: the service takes the user id from the session (never from the body), loads the sending wallet and compares `ownerId`; on a mismatch return 404 as if the wallet did not exist, so valid ids do not leak. You can also filter in the query itself: `findByIdAndOwnerId(fromWalletId, userId)`.
