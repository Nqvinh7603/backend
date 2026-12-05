A warehouse map is up to 1000 × 1000 cells; some rectangles are walls, the rest is floor for a trolley.

**Task**

For each start cell, count the floor cells the trolley can reach, moving between floor cells that share an edge (up, down, left, right).

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: the first line is `R C K`; the next K lines are walls `r1 c1 r2 c2` (every cell with `r1 ≤ r ≤ r2`, `c1 ≤ c ≤ c2` is wall, numbered from 0); each remaining line is a query `r c`.
- Output: each query prints `area N`, N including the start cell; if the start is a wall, N = 0.

**Constraints**

- 1 ≤ R, C ≤ 1000; 0 ≤ K ≤ 100; at most 5 queries.
