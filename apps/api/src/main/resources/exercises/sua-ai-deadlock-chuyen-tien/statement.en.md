A bank runs hundreds of transfers in parallel, sometimes two in opposite directions between the same two accounts.

**Task**

`Bank.transfer` moves money between two accounts and rejects it when the source lacks funds. No command may get stuck, whichever direction it runs.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format. Only `Bank` needs fixing; keep the harness (`Account`, `race`, `main`) as it is.

**Input / Output**

- Input: the first line is the starting balances `A=100 B=50 …`; each next line is a command.
- `transfer X Y M`: move M from X to Y, print `ok` or `rejected`.
- `race X Y M1 M2`: one thread moves M1 from X to Y while another moves M2 from Y to X (the second starts while the first is debiting). Print `race R1 R2` (`ok`/`rejected` per thread), or `deadlock` if the threads block each other; the harness then stops.
- `balance X`: print `X S`, S the current balance.

**Constraints**

- At most 100 commands; integer amounts, 1 ≤ M ≤ 10^9.
