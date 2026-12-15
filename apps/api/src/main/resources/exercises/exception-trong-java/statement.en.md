An e-wallet processes thousands of transfers a minute; a rejected transfer must never leave a balance half-updated.

**Task**

Write `transfer`: throw business exceptions (unchecked, all extending `WalletException`) and **validate everything before touching a balance**. In `main`, catch each type and print the right line.

**Input / Output**

- Input: the first line lists accounts `id:balance` separated by spaces (`A:1000 B:0`); each next line is a transfer `from to amount`.
- Output per transfer, checked in exactly this order: amount ≤ 0 → `REJECTED InvalidAmount`; same account → `REJECTED SameAccount`; unknown account → `REJECTED UnknownAccount <id>` (check `from` before `to`); not enough money → `REJECTED InsufficientFunds missing <shortfall>`.
- Success: `OK #n`, n = successful transfers so far.
- Last line: balances in the order of the first line, `A=700.00 B=300.00`. Every number has 2 decimals.

**Constraints**

- Each account appears once on the first line; amounts are decimals and may be negative.
- Starting balances and transfer amounts are rounded to 2 decimals (`HALF_UP`) before any check: `0.001` becomes `0.00`, so `InvalidAmount`.
