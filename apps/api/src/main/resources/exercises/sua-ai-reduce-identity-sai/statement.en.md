The monthly report prints each account's best day: the day with the largest net cash flow (money in minus money out). Each stdin line is `ACCOUNT v1 v2 …`: the net flow per day, integers that may be negative, |v| ≤ 10^12. An account may have no days (just the id). At most 1000 lines, at most 31 values per line.

For each line, in input order, print `ACCOUNT best=X` with X the largest value, or `ACCOUNT best=none` when there are no days.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
