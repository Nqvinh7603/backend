Lets a user move money from their wallet to another wallet.

**Changes**
- `Wallet` entity with `debit` / `credit`; `debit` refuses when the balance is too low.
- `TransferRequest` validates the wallet ids.
- `WalletService.transfer`: loads both wallets, debits the sender, credits the receiver, saves both and logs.

**Testing**
- Unit test: transferring 50,000 out of 100,000 leaves 50,000; a short wallet throws `InsufficientBalanceException`.
