A log viewer jumps to a point in time in a file sorted by time. Each line it reads is one disk access.

**Task**

Write `firstAtOrAfter(log, t)`: return the index (from 0) of the **first** line whose time is ≥ `t`; if there is none, return `log.size()`. Read the data only through `log.timeAt(i)` and `log.size()`.

**Input / Output**

- Input: the first line is N and Q. The second line has N times (ms) in ascending order, possibly with duplicates. Then Q lines, one value `t` each.
- Output: for each `t`, one line `LINE_NUMBER TIME` (line numbers count from 1), or `none` when every line is before `t`.
- A search that calls `timeAt` more than 40 times prints `too many reads`.

**Constraints**

- 1 ≤ N ≤ 20,000; 1 ≤ Q ≤ 1,000; 0 ≤ times, `t` ≤ 10^15.
