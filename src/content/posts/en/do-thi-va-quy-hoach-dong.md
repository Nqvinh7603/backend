---
title: "Interview practice: graphs and dynamic programming in Java"
description: "Eleven LeetCode-style interview problems on graphs and dynamic programming: graph representations, BFS/DFS on grids, topological sort, shortest paths with BFS and Dijkstra, union-find; spotting DP, top-down memo and bottom-up tables through climbing stairs, coin change, LIS, LCS, 0/1 knapsack and edit distance. With a pattern cheat table and tested Java 21 code."
date: 2026-11-18
area: dsa
level: mid
kind: practice
series: backend-fundamentals
tags: [graph, bfs, dijkstra, union-find, dynamic-programming, topological-sort]
---

> Series **Algorithm interview practice**: [1. Trees and heaps](/en/posts/cay-va-heap-cho-phong-van) · **2. Graphs and dynamic programming**

Eleven common interview problems on graphs and dynamic programming, each with a short problem statement, the idea, a tested Java 21 solution, complexity and edge cases. At the end there is a "signal in the problem → technique" table for quick review. Read first: [trees and heaps](/en/posts/cay-va-heap-cho-phong-van) (BFS, `PriorityQueue`) and [memoization and tabulation](/en/posts/bai-tap-de-quy-va-sap-xep).

:::summary
- Graphs are almost always stored as an **adjacency list**; a 2D grid is an implicit graph where each cell links to its 4 neighbours. BFS/DFS are both O(V + E).
- Shortest path: unweighted means **BFS**; non-negative weights mean **Dijkstra** with a `PriorityQueue`, O(E log V).
- An order with dependencies ("prerequisites") is a **topological sort**; if not every node gets placed, there is a cycle.
- "Are these in the same group?" while edges keep arriving: **union-find**, close to O(1) per operation.
- Dynamic programming = overlapping subproblems + the big answer built from smaller ones. Define `dp[...]` in words first, then write the formula.
- Trap #1: marking visited when you **take a node out** of the queue (mark it when you **put it in**); a 0/1 knapsack that loops capacity upwards reuses an item.

**Picture it:** BFS is an oil spill spreading over a map; Dijkstra spreads by real travel time. Dynamic programming is filling a spreadsheet: each cell uses a few cells filled before it.
:::

**At a glance:**

```mermaid
flowchart TD
  Q{"Signal in the problem"} -->|"Grid, connected regions"| G["BFS/DFS on the grid"]
  Q -->|"Shortest, unweighted"| B["BFS by levels"]
  Q -->|"Shortest, non-negative weights"| D["Dijkstra + PriorityQueue"]
  Q -->|"Order with dependencies"| T["Topological sort, Kahn"]
  Q -->|"Same group, edges arrive"| U["Union-find"]
  Q -->|"Count ways, min, max, repeats"| P["Dynamic programming"]
  P --> P1["Top-down memo"]
  P --> P2["Bottom-up table"]
```

::::sheet
### Representing graphs
Graphs are almost always stored as an **adjacency list**. A 2D grid is an implicit graph: each cell links to its 4 neighbours, no graph to build.

| Storage | Memory | Use when |
| --- | --- | --- |
| Adjacency list | O(V + E) | Sparse graphs: most problems |
| Adjacency matrix | O(V²) | Dense graphs, small V |

### BFS, DFS and Dijkstra
**BFS** uses a queue and gives the shortest path by edge count. With non-negative edge weights use **Dijkstra** with a `PriorityQueue`, O(E log V).

```mermaid
flowchart TD
  A{"Shortest path?"} -->|unweighted| B["Level-order BFS, O(V + E)"]
  A -->|non-negative weights| C["Dijkstra + heap, O(E log V)"]
  A -->|negative edges| D["Bellman-Ford, O(V·E)"]
```

### Topological sort and union-find
**Topological sort** (Kahn) orders things with dependencies; if not every vertex gets placed, there is a cycle. **Union-find** answers "same group?" as edges arrive, in near O(1).

- Kahn: queue in-degree-0 vertices, decrement their neighbours
- Union-find: path compression + union by rank
- An edge joining an existing group closes a cycle

### Dynamic programming
Use it when the problem asks for **number of ways or min/max** and subproblems repeat. Define `dp[...]` **in one sentence** first, then write the recurrence.

| Problem | `dp` means | Transition |
| --- | --- | --- |
| Climbing stairs | Ways to reach step i | `ways[i-1] + ways[i-2]` |
| Coin change | Fewest coins for a | `min(dp[a-c] + 1)` |
| 0/1 knapsack | Best value, capacity c | c descending |

### Getting 0/1 knapsack right
Loop capacity **from high to low** so `dp[c - w]` is still the value before this item. Looping upward reuses one item many times.

```java
for (int i = 0; i < weight.length; i++)
  for (int c = cap; c >= weight[i]; c--)
    dp[c] = Math.max(dp[c],
        dp[c - weight[i]] + value[i]);
```

### Remember
- State the signal, technique and complexity before coding.
- Top-down memo is easy; bottom-up tables never overflow the stack.
- Coin change: "infinity" is `amount + 1` to avoid overflow.
- Knapsack O(n·C) is pseudo-polynomial; huge C rules it out.
### Interview points
- BFS or Dijkstra? → Unweighted: BFS; non-negative weights: Dijkstra.
- Detect a directed cycle? → Kahn fails to place every vertex.
- Why not greedy coin change? → `{1, 3, 4}` for 6: greedy 3 coins, best 2.
### Common mistakes
- Marking visited when dequeuing instead of when enqueuing.
- Recursive DFS on a 300×300 all-land grid: `StackOverflowError`.
- Using Dijkstra with negative edges gives wrong answers.
::::

## 1. Graph representations, BFS and DFS

**Key idea:** graphs are usually stored as an adjacency list `List<List<Integer>>`. BFS uses a queue and gives the shortest path by edge count; DFS uses a stack or recursion and suits regions and cycles.

| Storage | Memory | "Is u linked to v?" | Use when |
| --- | --- | --- | --- |
| Adjacency list | O(V + E) | O(degree of u) | sparse graphs: most problems |
| Adjacency matrix | O(V²) | O(1) | dense graphs, small V |

A 2D grid doesn't need a graph built: the neighbours of cell `(r, c)` are `(r ± 1, c)`, `(r, c ± 1)` that are still inside the grid.

### 1.1. Number of islands (similar to LeetCode 200)

**Problem:** a grid of `'1'` (land) and `'0'` (water); count the islands, where an island is land cells connected horizontally or vertically.

**Idea:** scan every cell; on a land cell, increment the counter and flood it (BFS), turning the whole island into `'0'`.

::::deep[Solution: counting islands with BFS]
```java
import java.util.*;

public class Main {
    static final int[][] DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

    static int numIslands(char[][] grid) {
        if (grid.length == 0) return 0;
        int rows = grid.length, cols = grid[0].length, count = 0;
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] != '1') continue;
                count++;
                Deque<int[]> queue = new ArrayDeque<>();
                queue.offer(new int[]{r, c});
                grid[r][c] = '0';                       // mark when enqueued, not when polled
                while (!queue.isEmpty()) {
                    int[] cell = queue.poll();
                    for (int[] d : DIRS) {
                        int nr = cell[0] + d[0], nc = cell[1] + d[1];
                        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] == '1') {
                            grid[nr][nc] = '0';
                            queue.offer(new int[]{nr, nc});
                        }
                    }
                }
            }
        }
        return count;
    }

    static char[][] grid(String... rows) {
        char[][] g = new char[rows.length][];
        for (int i = 0; i < rows.length; i++) g[i] = rows[i].toCharArray();
        return g;
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(1, numIslands(grid("11110", "11010", "11000", "00000")));
        check(3, numIslands(grid("11000", "11000", "00100", "00011")));
        check(2, numIslands(grid("10", "01")));   // diagonal cells are two islands
        check(0, numIslands(grid("000")));
    }
}
```

The solution modifies `grid` in place. If the input must not change, use a `boolean[][] visited`, and say so to the interviewer.

:::pitfall[Marking visited when polling from the queue]{level=mid}
If you only mark a cell on `poll()`, the same cell can be `offer`ed many times from different neighbours, so the queue bloats and gets much slower on big grids. Rule for BFS: mark **as soon as you enqueue**. Dijkstra is the exception: a distance is final only when it comes out of the heap.
:::
::::

**Complexity:** O(R·C) time and space.

**Edge cases:** an empty grid; all water; two diagonal cells are **two** islands.

:::pitfall[Recursive DFS on a large grid overflows the stack]{level=mid}
Recursive DFS is the shortest solution, but the recursion can be as deep as the number of land cells. I measured on JDK 21 with the default stack, all-land grids: 100×100 runs, 300×300 throws `StackOverflowError`, 1000×1000 only runs with `-Xss64m`. The BFS version handles 1000×1000 fine.
:::

### 1.2. Shortest path in a binary matrix (similar to LeetCode 1091)

**Problem:** an n×n grid of 0 (open) and 1 (blocked). Find the number of cells on the shortest path from the top-left to the bottom-right corner, moving in 8 directions; return -1 if there is none.

**Idea:** every step costs the same, so **BFS by levels**: the first time you reach the target is the shortest path.

::::deep[Solution: BFS on an 8-direction grid]
```java
import java.util.*;

public class Main {
    static int shortestPathBinaryMatrix(int[][] grid) {
        int n = grid.length;
        if (grid[0][0] == 1 || grid[n - 1][n - 1] == 1) return -1;
        Deque<int[]> queue = new ArrayDeque<>();
        queue.offer(new int[]{0, 0});
        grid[0][0] = 1;                                     // visited
        for (int dist = 1; !queue.isEmpty(); dist++) {
            for (int size = queue.size(); size > 0; size--) {
                int[] cell = queue.poll();
                if (cell[0] == n - 1 && cell[1] == n - 1) return dist;
                for (int dr = -1; dr <= 1; dr++) {
                    for (int dc = -1; dc <= 1; dc++) {
                        int r = cell[0] + dr, c = cell[1] + dc;
                        if (r >= 0 && r < n && c >= 0 && c < n && grid[r][c] == 0) {
                            grid[r][c] = 1;
                            queue.offer(new int[]{r, c});
                        }
                    }
                }
            }
        }
        return -1;
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(2, shortestPathBinaryMatrix(new int[][]{{0, 1}, {1, 0}}));
        check(4, shortestPathBinaryMatrix(new int[][]{{0, 0, 0}, {1, 1, 0}, {1, 1, 0}}));
        check(-1, shortestPathBinaryMatrix(new int[][]{{1, 0, 0}, {1, 1, 0}, {1, 1, 0}}));
        check(1, shortestPathBinaryMatrix(new int[][]{{0}}));
    }
}
```
::::

**Complexity:** O(n²) time and space.

**Edge cases:** start or end blocked; a 1×1 grid (answer 1).

## 2. Topological sort: ordering with dependencies

**Key idea:** a topological sort orders the nodes of a directed graph so that for every edge `u → v`, `u` comes before `v`. It only works when there is **no cycle** (a DAG), so it doubles as cycle detection.

Kahn's algorithm: count the incoming edges (in-degree) of each node, enqueue the nodes with in-degree 0, take them out one by one and decrement the in-degree of the nodes they point to.

### 2.1. Course schedule (similar to LeetCode 207, 210)

**Problem:** `n` courses, a pair `{a, b}` means take `b` before `a`. Return an order that covers every course, or an empty array if impossible.

```java
import java.util.*;

public class Main {
    static int[] findOrder(int numCourses, int[][] prerequisites) {
        List<List<Integer>> next = new ArrayList<>();
        for (int i = 0; i < numCourses; i++) next.add(new ArrayList<>());
        int[] indegree = new int[numCourses];
        for (int[] p : prerequisites) {          // p = {course, prerequisite}
            next.get(p[1]).add(p[0]);
            indegree[p[0]]++;
        }
        Deque<Integer> ready = new ArrayDeque<>();
        for (int i = 0; i < numCourses; i++) if (indegree[i] == 0) ready.offer(i);
        int[] order = new int[numCourses];
        int taken = 0;
        while (!ready.isEmpty()) {
            int course = ready.poll();
            order[taken++] = course;
            for (int after : next.get(course)) {
                if (--indegree[after] == 0) ready.offer(after);
            }
        }
        return taken == numCourses ? order : new int[0];   // fewer => there is a cycle
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check("[0, 1, 2, 3]", Arrays.toString(findOrder(4, new int[][]{{1, 0}, {2, 0}, {3, 1}, {3, 2}})));
        check("[]", Arrays.toString(findOrder(2, new int[][]{{1, 0}, {0, 1}})));   // cycle
        check("[]", Arrays.toString(findOrder(1, new int[][]{{0, 0}})));           // self-dependency
    }
}
```

**Complexity:** O(V + E) time and space.

**Edge cases:** no prerequisites at all; a two-course cycle; a course that depends on itself `{0, 0}`.

## 3. Weighted shortest paths: Dijkstra

**Key idea:** with **non-negative** weights, Dijkstra always expands the node with the smallest tentative distance, taken from a min-heap. `PriorityQueue` can't "decrease a key", so we push a new entry and **skip stale entries** when they come out.

### 3.1. Network delay time (similar to LeetCode 743)

**Problem:** a network of `n` nodes (1..n) with directed edges `{u, v, w}`: a signal from u reaches v after w. Send a signal from node `k`; return the time until every node has it, or -1 if some node never gets it.

**Idea:** Dijkstra from `k`; the answer is the largest distance.

::::deep[Solution: Dijkstra with a PriorityQueue]
```java
import java.util.*;

public class Main {
    static int networkDelayTime(int[][] times, int n, int k) {
        List<List<int[]>> adj = new ArrayList<>();
        for (int i = 0; i <= n; i++) adj.add(new ArrayList<>());
        for (int[] t : times) adj.get(t[0]).add(new int[]{t[1], t[2]});   // u -> (v, w)

        int[] dist = new int[n + 1];
        Arrays.fill(dist, Integer.MAX_VALUE);
        dist[k] = 0;
        PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(a -> a[1])); // (node, dist)
        pq.offer(new int[]{k, 0});
        while (!pq.isEmpty()) {
            int[] top = pq.poll();
            int u = top[0], d = top[1];
            if (d > dist[u]) continue;                    // stale entry, a shorter path was found
            for (int[] edge : adj.get(u)) {
                int v = edge[0], nd = d + edge[1];
                if (nd < dist[v]) {
                    dist[v] = nd;
                    pq.offer(new int[]{v, nd});
                }
            }
        }
        int worst = 0;
        for (int i = 1; i <= n; i++) {
            if (dist[i] == Integer.MAX_VALUE) return -1;
            worst = Math.max(worst, dist[i]);
        }
        return worst;
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(2, networkDelayTime(new int[][]{{2, 1, 1}, {2, 3, 1}, {3, 4, 1}}, 4, 2));
        check(-1, networkDelayTime(new int[][]{{1, 2, 1}}, 2, 2));
        // the detour 1->3->4->2 (cost 3) beats the direct edge 1->2 (cost 10)
        check(3, networkDelayTime(new int[][]{{1, 2, 10}, {1, 3, 1}, {3, 4, 1}, {4, 2, 1}}, 4, 1));
    }
}
```

One test has a three-edge detour (total 3) that is cheaper than the direct edge (10): exactly where plain BFS would go wrong.
::::

**Complexity:** O(E log V) time, O(V + E) space.

**Edge cases:** an unreachable node; a single node.

:::pitfall[Dijkstra gives wrong answers with negative edges]{level=senior}
Dijkstra assumes a node's distance is final once it leaves the heap; a negative edge further on breaks that assumption. With negative edges use Bellman-Ford, O(V·E), which also detects negative cycles.
:::

## 4. Union-find: merging groups as you go

**Key idea:** union-find (disjoint set union) keeps disjoint groups, each a tree with a representative root; `find` returns the root, `union` links two roots. With **path compression** and **union by rank**, each operation is nearly O(1) (precisely O(α(n)), where α grows extremely slowly).

### 4.1. Redundant connection (similar to LeetCode 684)

**Problem:** a tree with n nodes got exactly one extra edge, so it has a cycle. Given the edge list, return the edge whose removal leaves a tree (if several, the one that appears last).

**Idea:** add the edges to union-find one by one; the first edge whose ends are **already in the same group** closes the cycle.

::::deep[Solution: union-find with path compression and union by rank]
```java
import java.util.*;

public class Main {
    static class UnionFind {
        private final int[] parent, rank;
        UnionFind(int n) {
            parent = new int[n];
            rank = new int[n];
            for (int i = 0; i < n; i++) parent[i] = i;
        }
        int find(int x) {
            while (parent[x] != x) {
                parent[x] = parent[parent[x]];          // path halving
                x = parent[x];
            }
            return x;
        }
        boolean union(int a, int b) {
            int ra = find(a), rb = find(b);
            if (ra == rb) return false;                 // already connected
            if (rank[ra] < rank[rb]) { int t = ra; ra = rb; rb = t; }
            parent[rb] = ra;                            // attach the shorter tree under the taller
            if (rank[ra] == rank[rb]) rank[ra]++;
            return true;
        }
    }

    static int[] findRedundantConnection(int[][] edges) {
        UnionFind uf = new UnionFind(edges.length + 1);
        for (int[] e : edges) if (!uf.union(e[0], e[1])) return e;
        return new int[0];
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check("[2, 3]", Arrays.toString(findRedundantConnection(new int[][]{{1, 2}, {1, 3}, {2, 3}})));
        check("[1, 4]", Arrays.toString(findRedundantConnection(new int[][]{{1, 2}, {2, 3}, {3, 4}, {1, 4}, {1, 5}})));
    }
}
```

`find` here uses "path halving" (point each node at its grandparent), a form of path compression without recursion.

:::tradeoff[Union-find or BFS/DFS for connected components]{level=senior}
- **BFS/DFS**: a fixed graph, asked once, O(V + E), and you get the path too.
- **Union-find**: edges keep arriving ("A friends B") interleaved with "same group?" queries. In exchange you can't delete edges and you don't get a path.
:::
::::

**Complexity:** O(E·α(V)), effectively O(E).

**Edge cases:** nodes are numbered from 1, so the arrays need `n + 1` slots.

## 5. Dynamic programming

**Key idea:** use dynamic programming (DP) when the problem asks for **the number of ways**, **a min/max** or **whether it's possible**, and each choice depends only on results of smaller subproblems. Process: define `dp[...]` in one sentence, write the transition, pick the base case, pick the fill order.

**Top-down memo** (recursion plus a cache) is easy to write; a **bottom-up table** (loops) can't overflow the stack and often shrinks memory. Detailed comparison in [the recursion practice post](/en/posts/bai-tap-de-quy-va-sap-xep).

| Problem | `dp` state | Transition |
| --- | --- | --- |
| Climbing stairs | `ways[i]`: ways to reach step i | `ways[i-1] + ways[i-2]` |
| Coin change | `dp[a]`: fewest coins for amount a | `min(dp[a - c] + 1)` |
| LIS | `dp[i]`: longest increasing run ending at i | `max(dp[j] + 1)` with `nums[j] < nums[i]` |
| LCS | `dp[i][j]`: LCS of `a[0..i)`, `b[0..j)` | match: diagonal + 1; else: `max` of two cells |
| 0/1 knapsack | `dp[c]`: best value with capacity c | `max(dp[c], dp[c - w] + v)`, c descending |
| Edit distance | `dp[i][j]`: edits turning `a[0..i)` into `b[0..j)` | match: diagonal; else: `1 + min` of three cells |

### 5.1. Climbing stairs (similar to LeetCode 70)

**Problem:** each move climbs 1 or 2 steps; how many ways are there to reach step n?

**Idea:** the last move is 1 step (from n-1) or 2 steps (from n-2), so this is Fibonacci; keep only the last two numbers.

```java
import java.util.*;

public class Main {
    static int climbStairs(int n) {
        int prev = 1, cur = 1;                 // ways(0), ways(1)
        for (int i = 2; i <= n; i++) {
            int next = prev + cur;
            prev = cur;
            cur = next;
        }
        return cur;
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(1, climbStairs(1));
        check(8, climbStairs(5));
        check(1836311903, climbStairs(45));
    }
}
```

**Complexity:** O(n), O(1) space. **Edge cases:** n = 1; n = 45 still fits an `int` (1,836,311,903), beyond that you need `long`.

### 5.2. Coin change, fewest coins (similar to LeetCode 322)

**Problem:** given coin denominations (unlimited supply) and an `amount`, find the fewest coins that make exactly that amount, or -1.

**Idea:** the last coin is some denomination `c`, and the rest `a - c` must use the fewest coins. "Infinity" is `amount + 1` so that `+1` can't overflow.

```java
import java.util.*;

public class Main {
    static int coinChange(int[] coins, int amount) {
        int[] dp = new int[amount + 1];                // dp[a] = fewest coins for amount a
        Arrays.fill(dp, amount + 1);                   // "infinity" that cannot overflow
        dp[0] = 0;
        for (int a = 1; a <= amount; a++) {
            for (int c : coins) {
                if (c <= a) dp[a] = Math.min(dp[a], dp[a - c] + 1);
            }
        }
        return dp[amount] > amount ? -1 : dp[amount];
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(3, coinChange(new int[]{1, 2, 5}, 11));
        check(-1, coinChange(new int[]{2}, 3));
        check(0, coinChange(new int[]{1}, 0));
        check(2, coinChange(new int[]{1, 3, 4}, 6));   // greedy would give 3
    }
}
```

::::deep[The same problem, written top-down with memo]
```java
import java.util.*;

public class Main {
    static int coinChangeMemo(int[] coins, int amount) {
        int[] memo = new int[amount + 1];
        Arrays.fill(memo, -2);                         // -2 = not computed yet
        return minCoins(coins, amount, memo);
    }
    private static int minCoins(int[] coins, int rest, int[] memo) {
        if (rest == 0) return 0;
        if (memo[rest] != -2) return memo[rest];
        int best = Integer.MAX_VALUE;
        for (int c : coins) {
            if (c > rest) continue;
            int sub = minCoins(coins, rest - c, memo);
            if (sub >= 0) best = Math.min(best, sub + 1);
        }
        return memo[rest] = (best == Integer.MAX_VALUE ? -1 : best);
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(3, coinChangeMemo(new int[]{1, 2, 5}, 11));
        check(-1, coinChangeMemo(new int[]{2}, 3));
        check(2, coinChangeMemo(new int[]{1, 3, 4}, 6));
    }
}
```

You must tell "not computed yet" (-2) apart from "impossible" (-1), otherwise impossible states are recomputed forever. With a large `amount` (around 10⁵ with a coin of 1), the recursion depth equals `amount` and the stack can overflow: that's why the bottom-up version is the default choice.
::::

**Complexity:** O(amount · k) for k denominations, O(amount) space. **Edge cases:** `amount = 0` returns 0; `[2]` with 3 returns -1.

:::pitfall[Greedy largest-coin-first does not give the fewest coins]{level=mid}
Denominations `{1, 3, 4}`, amount 6: largest-first gives `4 + 1 + 1` (3 coins), but the answer is `3 + 3` (2 coins). Greedy only works for a few special coin systems. Bring up this counterexample when explaining why you need DP.
:::

### 5.3. Longest increasing subsequence (similar to LeetCode 300)

**Problem:** find the length of the longest strictly increasing subsequence of an array (a subsequence keeps order but needn't be contiguous).

**Idea:** the O(n²) version follows the table above. The O(n log n) version: `tails[len - 1]` = the smallest last element of an increasing run of length `len`; each new number binary-searches its slot.

```java
import java.util.*;

public class Main {
    static int lengthOfLIS(int[] nums) {
        int[] tails = new int[nums.length];            // tails[len-1] = smallest tail of an increasing run of length len
        int size = 0;
        for (int x : nums) {
            int lo = 0, hi = size;
            while (lo < hi) {                          // first tail >= x
                int mid = (lo + hi) >>> 1;
                if (tails[mid] < x) lo = mid + 1; else hi = mid;
            }
            tails[lo] = x;
            if (lo == size) size++;
        }
        return size;
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(4, lengthOfLIS(new int[]{10, 9, 2, 5, 3, 7, 101, 18}));
        check(1, lengthOfLIS(new int[]{7, 7, 7, 7}));
        check(0, lengthOfLIS(new int[]{}));
    }
}
```

::::deep[The O(n²) version and checking that both agree]
```java
import java.util.*;

public class Main {
    static int lisQuadratic(int[] nums) {
        int[] dp = new int[nums.length];               // dp[i] = LIS ending at i
        int best = 0;
        for (int i = 0; i < nums.length; i++) {
            dp[i] = 1;
            for (int j = 0; j < i; j++) if (nums[j] < nums[i]) dp[i] = Math.max(dp[i], dp[j] + 1);
            best = Math.max(best, dp[i]);
        }
        return best;
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(4, lisQuadratic(new int[]{0, 1, 0, 3, 2, 3}));
        check(4, lisQuadratic(new int[]{10, 9, 2, 5, 3, 7, 101, 18}));
        check(1, lisQuadratic(new int[]{7, 7, 7, 7}));
    }
}
```

I ran both versions on 500 random arrays (length 0 to 29, values -20 to 19, many duplicates): every result matched. Note that `tails` is **not** a real increasing subsequence of the array; only its length is meaningful. "First element ≥ x" is the lower-bound variant from [binary search](/en/posts/de-quy-va-tim-kiem-nhi-phan).
::::

**Complexity:** O(n log n) time, O(n) space. **Edge cases:** an empty array (0); all values equal (1, because it must be strictly increasing).

### 5.4. Longest common subsequence (similar to LeetCode 1143)

**Problem:** given two strings, find the length of their longest common subsequence (LCS).

**Idea:** look at the last characters of the two prefixes: if they match, both join the LCS; if not, drop the last character of one of the strings.

```java
import java.util.*;

public class Main {
    static int longestCommonSubsequence(String a, String b) {
        int m = a.length(), n = b.length();
        int[][] dp = new int[m + 1][n + 1];            // dp[i][j] = LCS of a[0..i) and b[0..j)
        for (int i = 1; i <= m; i++) {
            for (int j = 1; j <= n; j++) {
                dp[i][j] = a.charAt(i - 1) == b.charAt(j - 1)
                        ? dp[i - 1][j - 1] + 1
                        : Math.max(dp[i - 1][j], dp[i][j - 1]);
            }
        }
        return dp[m][n];
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(3, longestCommonSubsequence("abcde", "ace"));
        check(0, longestCommonSubsequence("abc", "def"));
        check(0, longestCommonSubsequence("", "abc"));
    }
}
```

**Complexity:** O(m·n); if you only need the length, keep two rows for O(n) memory. **Edge cases:** an empty string; no common characters.

### 5.5. 0/1 knapsack and partition into equal halves (similar to LeetCode 416)

**Problem:** (a) 0/1 knapsack: each item has a weight and a value and can be taken **at most once**; find the best total value within capacity C. (b) can an array of positive numbers be split into two parts with equal sums?

**Idea:** for each item, loop c **from high to low** so that `dp[c - w]` still holds the value **before** this item was considered. Problem (b) is a knapsack that asks "can we hit exactly sum/2?".

```java
import java.util.*;

public class Main {
    static int knapsack(int[] weight, int[] value, int capacity) {
        int[] dp = new int[capacity + 1];              // dp[c] = best value with capacity c
        for (int i = 0; i < weight.length; i++) {
            for (int c = capacity; c >= weight[i]; c--) {   // backwards: each item used at most once
                dp[c] = Math.max(dp[c], dp[c - weight[i]] + value[i]);
            }
        }
        return dp[capacity];
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(9, knapsack(new int[]{1, 3, 4, 5}, new int[]{1, 4, 5, 7}, 7));
        check(0, knapsack(new int[]{5}, new int[]{10}, 4));
        check(10, knapsack(new int[]{2}, new int[]{10}, 4));   // the item is taken once, not twice
    }
}
```

::::deep[Solution: partition into equal halves]
```java
import java.util.*;

public class Main {
    static boolean canPartition(int[] nums) {
        int sum = Arrays.stream(nums).sum();
        if (sum % 2 == 1) return false;
        int target = sum / 2;
        boolean[] reach = new boolean[target + 1];
        reach[0] = true;
        for (int x : nums) {
            for (int s = target; s >= x; s--) reach[s] |= reach[s - x];
        }
        return reach[target];
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(true, canPartition(new int[]{1, 5, 11, 5}));
        check(false, canPartition(new int[]{1, 2, 3, 5}));
    }
}
```

`reach[s]` = can some subset sum to exactly s. An odd total returns `false` immediately.
::::

**Complexity:** O(n·C) time, O(C) space: "pseudo-polynomial", useless when C is around 10⁹. **Edge cases:** no item fits.

:::pitfall[A 0/1 knapsack that loops capacity upwards reuses items]{level=mid}
If `c` goes upwards, `dp[c - w]` may already include the current item, so the item is taken again: that's the **unbounded** knapsack, right for coin change, wrong for 0/1. I tried one item of weight 2 and value 10 with capacity 4: looping downwards gives 10 (correct), upwards gives 20.
:::

### 5.6. Edit distance (similar to LeetCode 72)

**Problem:** given two strings, find the minimum number of operations (insert, delete, replace one character) to turn the first into the second.

**Idea:** if the last characters match it costs nothing; otherwise 1 + the minimum of replace (diagonal), delete (above), insert (left). Base case: turning a prefix of length i into the empty string takes i deletions.

::::deep[Solution: edit distance]
```java
import java.util.*;

public class Main {
    static int minDistance(String a, String b) {
        int m = a.length(), n = b.length();
        int[][] dp = new int[m + 1][n + 1];            // dp[i][j] = edits to turn a[0..i) into b[0..j)
        for (int i = 0; i <= m; i++) dp[i][0] = i;     // delete everything
        for (int j = 0; j <= n; j++) dp[0][j] = j;     // insert everything
        for (int i = 1; i <= m; i++) {
            for (int j = 1; j <= n; j++) {
                if (a.charAt(i - 1) == b.charAt(j - 1)) dp[i][j] = dp[i - 1][j - 1];
                else dp[i][j] = 1 + Math.min(dp[i - 1][j - 1],              // replace
                                    Math.min(dp[i - 1][j], dp[i][j - 1])); // delete, insert
            }
        }
        return dp[m][n];
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(3, minDistance("horse", "ros"));
        check(5, minDistance("intention", "execution"));
        check(3, minDistance("", "abc"));
        check(0, minDistance("abc", "abc"));
    }
}
```

Test results: `horse → ros` = 3, `intention → execution` = 5, `"" → abc` = 3, two equal strings = 0.
::::

**Complexity:** O(m·n) time, memory can drop to O(n). Used in spelling suggestions and fuzzy search.

## 6. Pattern cheat table

**Key idea:** find the signal, pick the technique, state the complexity **before** you code.

| Signal in the problem | Technique | Typical complexity |
| --- | --- | --- |
| Fact about a whole tree (height, diameter, LCA) | recursion "ask both children" | O(n) |
| By level; shortest, unweighted | BFS | O(V + E) |
| Grid, count regions, flood fill | BFS/DFS on the grid | O(R·C) |
| Order with dependencies; directed cycle | topological sort | O(V + E) |
| Shortest, non-negative weights | Dijkstra + heap | O(E log V) |
| "Same group?", edges arrive over time | union-find | near O(1) |
| K largest, merge K sequences | heap of size K | O(n log K) |
| Median of a stream | two heaps | O(log n) |
| Neighbour ≤ x, ≥ x in a changing set | `TreeMap` | O(log n) |
| Count ways, min/max, repeated subproblems | dynamic programming | states × cost per state |
| Two strings, matching prefixes | 2D DP | O(m·n) |
| Take or skip each item, capped total | knapsack | O(n · C) |

## Exercises

### Exercise 1: Rotting oranges (similar to LeetCode 994)

**Problem:** a grid of 0 (empty), 1 (fresh orange), 2 (rotten orange). Every minute, rotten oranges rot the fresh oranges next to them. Return the minutes until no fresh orange is left, or -1.

::::deep[Solution to Exercise 1: multi-source BFS]
Put **all** rotten oranges into the queue at the start (multi-source BFS); each BFS level is one minute. Count the fresh oranges to know when you're done and to detect oranges that are never reached.

```java
import java.util.*;

public class Main {
    static final int[][] DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

    static int orangesRotting(int[][] grid) {
        int rows = grid.length, cols = grid[0].length, fresh = 0;
        Deque<int[]> queue = new ArrayDeque<>();
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] == 2) queue.offer(new int[]{r, c});   // every rotten orange is a source
                else if (grid[r][c] == 1) fresh++;
            }
        int minutes = 0;
        while (fresh > 0 && !queue.isEmpty()) {
            for (int size = queue.size(); size > 0; size--) {
                int[] cell = queue.poll();
                for (int[] d : DIRS) {
                    int r = cell[0] + d[0], c = cell[1] + d[1];
                    if (r >= 0 && r < rows && c >= 0 && c < cols && grid[r][c] == 1) {
                        grid[r][c] = 2;
                        fresh--;
                        queue.offer(new int[]{r, c});
                    }
                }
            }
            minutes++;
        }
        return fresh == 0 ? minutes : -1;
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(4, orangesRotting(new int[][]{{2, 1, 1}, {1, 1, 0}, {0, 1, 1}}));
        check(-1, orangesRotting(new int[][]{{2, 1, 1}, {0, 1, 1}, {1, 0, 1}}));
        check(0, orangesRotting(new int[][]{{0, 2}}));
    }
}
```

O(R·C). Edge cases: no fresh oranges (0 minutes), fresh oranges but no rotten ones (-1).
::::

### Exercise 2: House robber (similar to LeetCode 198)

**Problem:** each house on a street holds some money; you can't take two adjacent houses. Find the largest total.

::::deep[Solution to Exercise 2: DP with two states]
At each house there are only two states: take it or skip it. Taking this house means the previous one was skipped; skipping it means the best of the two previous states.

```java
import java.util.*;

public class Main {
    static int rob(int[] nums) {
        int skip = 0, take = 0;            // best so far if we skipped / took the previous house
        for (int x : nums) {
            int newTake = skip + x;
            skip = Math.max(skip, take);
            take = newTake;
        }
        return Math.max(skip, take);
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(4, rob(new int[]{1, 2, 3, 1}));
        check(12, rob(new int[]{2, 7, 9, 3, 1}));
        check(0, rob(new int[]{}));
    }
}
```

O(n) time, O(1) space. `[1, 2, 3, 1]` gives 4, `[2, 7, 9, 3, 1]` gives 12, an empty array gives 0.
::::

::::deep[How I tested every solution]
Every solution lives in one file, `GraphsDp.java`, with a self-checking `main`, run with `java GraphsDp.java` on JDK 21. Result: `passed=55 failed=0`.

- Islands: the 1-island and 3-island examples, all water, two diagonal cells (2 islands), a 1000×1000 all-land grid (1 island, no stack overflow with BFS).
- Courses: the test checks the returned order **satisfies every prerequisite** instead of comparing a fixed array; a two-course cycle; no prerequisites; a self-dependency.
- Grid BFS: 2×2 diagonal (2), a 3×3 detour (4), blocked start, 1×1, no path.
- Dijkstra: the basic example (2), an unreachable node (-1), a three-edge detour cheaper than the direct edge (3), a single node (0).
- Union-find: a triangle cycle, a cycle in the middle of the list.
- DP: stairs 1, 2, 5, 45; coin change, both versions, with `{1, 3, 4}` → 6 (the greedy counterexample); LIS versions agreeing on 500 random arrays; LCS; knapsack and partition; edit distance, four cases.
- A separate measurement of recursive DFS stack limits on all-land grids: 100×100 runs, 300×300 `StackOverflowError`, 1000×1000 runs with `-Xss64m`.
::::

## Remember

- Can explain why BFS gives the shortest path without weights, and when you must switch to Dijkstra.
- Can write Kahn's algorithm and use it to detect a cycle.
- Can write union-find with path compression and union by rank.
- Can define `dp[...]` in one sentence for all six DP problems.
- Can name the technique and complexity for a new problem using the pattern table.

## Interview questions

### Junior

:::interview[Why does BFS find the shortest path in an unweighted graph while DFS doesn't?]{level=junior}
**Because BFS visits nodes in order of distance: all nodes 1 edge away, then 2 edges away, so the first time it meets the target is via the fewest edges.**

DFS goes deep down one branch and can reach the target by a long detour before ever trying the short path. To get the shortest path from DFS you'd have to try every path, which is exponential.
:::

:::interview[Store a graph as an adjacency list or an adjacency matrix?]{level=junior}
**Almost always an adjacency list: O(V + E) memory, and iterating neighbours costs exactly the number of neighbours. A matrix only pays off for dense graphs with small V.**

A matrix costs O(V²): a million nodes is 10¹² cells, impossible. In exchange it answers "is u linked to v?" in O(1).
:::

### Mid

:::interview[How do you detect a cycle in a directed graph?]{level=mid}
**Run Kahn's algorithm: if fewer than V nodes come out, there is a cycle. Or DFS with three colours: reaching a "grey" node again (one still on the current path) means a cycle.**

Undirected graphs are simpler: union-find, or a DFS that reaches a visited node that isn't the direct parent.
:::

:::interview[How do you recognise a dynamic programming problem?]{level=mid}
**Two signs: it asks for a number of ways, a min/max or whether something is possible; and the naive recursive solution solves the same subproblem many times.**

Approach: write the brute-force recursion first, see which parameters identify a subproblem (that's the state), add a memo. Then, if needed, convert to a bottom-up table and shrink the memory. If one local choice is always right (and you can prove it), that's greedy and you don't need DP.
:::

:::interview[Dijkstra with Java's PriorityQueue: what's the complexity, and why the "skip stale entries" line?]{level=mid}
**O(E log V). `PriorityQueue` can't update the key of an element already inside, so we push a new entry whenever we find a shorter path, and when an entry comes out with a distance larger than the current `dist`, we skip it.**

Without that line the result is still correct, but every stale entry walks all its neighbours again, wasting time. Calling `remove(o)` to delete the old entry is O(n) each time, which is worse.
:::

### Senior

:::interview[How is union-find optimised, and what is its complexity?]{level=senior}
**Two optimisations: path compression (during `find`, point nodes straight at the root) and union by rank or size (attach the shorter tree under the taller). Together they give O(α(n)) per operation, effectively constant.**

Either one alone already gives O(log n) per operation. Real uses: Kruskal's minimum spanning tree, merging duplicate accounts by email or phone number, detecting a cycle when adding an edge.
:::

:::interview[Where does topological sort show up in backend systems?]{level=senior}
**Anywhere "this must run after that": module build order (the Maven reactor), bean initialisation order in Spring, DAGs in schedulers such as Airflow, the order of creating tables with foreign keys.**

What matters in the design: detect cycles and report them clearly (Spring reports circular dependencies at startup), and use all in-degree-0 nodes at once to run work in parallel.
:::

:::interview[LCS or edit distance on two 100,000-character strings: what's wrong with an m×n table, and how do you handle it?]{level=senior}
**A table of 10¹⁰ cells doesn't fit in memory, and 10¹⁰ operations take around 100 seconds (estimating 10⁸ operations per second). If you only need the length, keep two rows for O(n) memory; if you need the alignment too, use divide and conquer (Hirschberg).**

In practice the `diff` tool uses Myers' algorithm, O((m + n)·D) where D is the number of differences, very fast when two files are mostly the same. You can also cap the work: compute only a band around the diagonal when you only care whether the distance is ≤ k.
:::

## Useful phrases for interviews

- "I'd store the graph as an adjacency list since it's sparse."
- "Breadth-first search gives the shortest path when every edge costs the same."
- "I mark a cell as visited when I enqueue it, not when I dequeue it."
- "If I can't place every node in topological order, there's a cycle."
- "Dijkstra requires non-negative edge weights; otherwise I'd use Bellman-Ford."
- "Java's priority queue has no decrease-key, so I skip stale entries."
- "With path compression and union by rank, union-find is effectively constant time."
- "Overlapping subproblems are the signal for dynamic programming."
- "Let me define the state in one sentence first, then the transition."
- "Greedy fails here; with coins one, three and four, six needs two coins, not three."

---

Self-compiled notes from official documentation and hands-on practice.
