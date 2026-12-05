The monthly report prints the best day of up to 1000 accounts: the day with the largest net cash flow (in minus out).

**Task**

Find each account's largest value.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: each line is `ACCOUNT v1 v2 …`, the net flow per day (integers, possibly negative); a line may hold just the account id.
- Output: for each line, in input order, `ACCOUNT best=X` with X the largest value, or `ACCOUNT best=none` when there are no days.

**Constraints**

- At most 1000 lines, at most 31 values per line; |v| ≤ 10^12.
