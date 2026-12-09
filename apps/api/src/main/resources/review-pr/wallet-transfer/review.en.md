**Request changes.** This endpoint moves money, and right now any signed-in user can drain any wallet, and a crash halfway loses money.

**Blocking**
- `WalletService.java:18` has no `@Transactional`: `save(from)` at line 25 commits the debit before the credit at line 27, so a failure in between loses the money.
- `WalletService.java:19` loads `fromWalletId` from the request without checking that the wallet belongs to the caller (IDOR).
- `TransferRequest.java:8` accepts a negative or zero `amount`: `-500000` reverses the transfer and pulls money from the receiver.

**Should fix**
- `Wallet.java:19` stores the balance as `double`: `0.7 + 0.1` is `0.7999999999999999`, so exact balances get rejected and errors add up.

**What's good**
- `Wallet.debit` refuses an overdraft inside the entity, so the rule cannot be skipped by another caller.
- The transfer logs both wallet ids and the amount, which helps when reconciling.

**Tests to add**
- An integration test where the credit step throws: the sender's balance must stay unchanged.
- User A transferring from user B's wallet gets 404, and `amount = -1` gets 400.
