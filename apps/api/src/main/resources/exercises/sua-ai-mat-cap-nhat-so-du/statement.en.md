An e-wallet takes hundreds of deposits a second, sometimes two into the same wallet at once.

**Task**

`Wallet` deposits money, reading and writing balances through `BalanceStore`. No deposit may be lost, however many threads run.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format. Only `Wallet` needs fixing; keep the harness (`BalanceStore`, `race`, `main`) as it is.

**Input / Output**

- Input: the first line is the starting balances `W1=1000 W2=0 …`; each next line is a command.
- `deposit ID A`: one thread deposits A into wallet ID.
- `race ID A B`: two threads deposit A and B into wallet ID at the same time; the second starts while the first is inside `store.read`.
- `balance ID`: print `ID X`, X the current balance.

**Constraints**

- At most 100 commands; integer amounts, 1 ≤ A, B ≤ 10^9.
