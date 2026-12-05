Before each payroll run for up to 1000 employees, the system drops the accounts on the block list.

**Task**

Pay every account that is not blocked, keeping the original order.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: line 1 is `recipients ID ID …` (payees, in payout order); line 2 is `blocked ID ID …` (may be just the word `blocked`).
- Output: `pay ID` for each account paid, in the original order, then a last line `skipped N`: the number of accounts dropped.

**Constraints**

- 1–1000 payee ids.
