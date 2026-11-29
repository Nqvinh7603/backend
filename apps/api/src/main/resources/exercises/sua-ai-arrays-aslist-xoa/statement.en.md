Before a bulk salary payout, the system drops the accounts on the block list. Stdin has two lines:

- `recipients ID ID …`: the payee accounts, in payout order (1–1000 ids);
- `blocked ID ID …`: the block list (may be just the word `blocked`).

Print `pay ID` for each account paid, in the original order, then a last line `skipped N`: the number of accounts dropped.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
