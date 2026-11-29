The warehouse map is a grid of R rows × C columns. Some rectangles are walls; the rest is floor. A trolley moves between two floor cells that share an edge (up, down, left, right).

The first stdin line is `R C K` (1 ≤ R, C ≤ 1000, 0 ≤ K ≤ 100). The next K lines are walls `r1 c1 r2 c2`: every cell with `r1 ≤ r ≤ r2`, `c1 ≤ c ≤ c2` is wall (numbered from 0). Each remaining line is a query `r c` (at most 5).

For each query print `area N`: the number of floor cells the trolley can reach from cell `(r, c)`, that cell included; if the start is a wall, N = 0.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
