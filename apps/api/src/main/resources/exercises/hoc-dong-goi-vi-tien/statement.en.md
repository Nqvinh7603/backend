An e-wallet receives deposits and withdrawals from many parts of an app. The wallet has to guard its own rules, whoever calls it.

**Task**

Write the method `withdraw(int amount)`. If the withdrawal is allowed, take the money out and return `true`. If it breaks a rule, return `false` and leave the balance alone.

**Input / Output**

- Input: the first line is the number of commands. Each command takes two lines: `NAP` (deposit) or `RUT` (withdraw), then the amount.
- Output: one line per command, `xong` (done) or `từ chối` (refused), then the balance (`Số dư`). The printing is already there.
- Three rules for a withdrawal: the amount must be above 0, at most 5,000,000 each time, and no more than the balance.

**Constraints**

- 1 to 20 commands; amounts from -10,000,000 to 10,000,000.
