The first stdin line lists accounts `id:balance` separated by spaces, e.g. `A:1000 B:0`. Every next line is a transfer `from to amount`.

Write `transfer` so it throws business exceptions (unchecked, all extending `WalletException`) and **validates everything before touching a balance**. For each transfer print:

- success: `OK #n` (n = successful transfers so far);
- amount ≤ 0: `REJECTED InvalidAmount`;
- same account: `REJECTED SameAccount`;
- unknown account: `REJECTED UnknownAccount <id>` (check `from` before `to`);
- not enough money: `REJECTED InsufficientFunds missing <shortfall>`.

Check order: amount, same account, unknown account, balance. Finally print balances in the order of the first line: `A=700.00 B=300.00`. Every number has 2 decimals.
