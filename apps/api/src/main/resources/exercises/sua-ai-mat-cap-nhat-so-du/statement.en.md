`Wallet` deposits money into wallets, reading and writing balances through `BalanceStore`. The first stdin line is the starting balances `W1=1000 W2=0 …`. Each following line is a command (at most 100):

- `deposit ID A`: one thread deposits A into wallet ID;
- `race ID A B`: two threads deposit A and B into wallet ID at the same time; the second starts while the first is inside `store.read`;
- `balance ID`: print `ID X`, X the current balance.

Every amount is an integer 1 ≤ A, B ≤ 10^9. No deposit may be lost, however many threads run.

An AI wrote the code below. The examples pass, but some hidden tests fail. Only `Wallet` needs fixing; keep the harness (`BalanceStore`, `race`, `main`) as it is.
