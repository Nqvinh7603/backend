`Bank.transfer` moves money between two accounts; a transfer is rejected when the source account lacks funds. The first stdin line is the starting balances `A=100 B=50 …`. Each following line is a command (at most 100):

- `transfer X Y M`: move M from X to Y, print `ok` or `rejected`;
- `race X Y M1 M2`: at the same time one thread moves M1 from X to Y and another moves M2 from Y to X; the second thread starts while the first is debiting. Print `race R1 R2` (`ok`/`rejected` for each thread), or `deadlock` if the two threads block each other (the harness then stops running commands);
- `balance X`: print `X S`, S the current balance.

Every amount is an integer, 1 ≤ M ≤ 10^9. No command may get stuck, whichever direction it runs.

An AI wrote the code below. The examples pass, but some hidden tests fail. Only `Bank` needs fixing; keep the harness (`Account`, `race`, `main`) as it is.
