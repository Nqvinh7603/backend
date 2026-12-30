---
title: "Interview practice: graphs and dynamic programming in Java"
description: "Greedy coin change gives 3 coins when the answer is 2, and a BFS puts every cell in the queue twice. Starting from those two bugs, see how to think through dynamic programming, BFS, Dijkstra, topological sort and union-find in an interview."
date: 2026-11-18
area: dsa
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [graph, bfs, dijkstra, union-find, dynamic-programming, topological-sort]
---

> Series **Algorithm interview practice**: [1. Trees and heaps](/en/posts/cay-va-heap-cho-phong-van) · **2. Graphs and dynamic programming**

:::summary
In dynamic programming, once you can say in one sentence what `dp[...]` means, the formula almost writes itself. In graph problems, check whether the edges have different costs before you choose between BFS and Dijkstra. The two most common mistakes are trusting a greedy solution without looking for a counterexample, and marking a cell as visited too late.
:::

::::sheet
### Adjacency list and adjacency matrix
Most graph problems use an **adjacency list**. A 2D grid is a graph too: each cell connects to 4 neighbours.

| Storage | Memory | Use when |
| --- | --- | --- |
| Adjacency list | O(V + E) | Sparse graphs |
| Adjacency matrix | O(V²) | Dense graphs with small V |

### BFS, Dijkstra and Bellman-Ford
**BFS** uses a queue and finds the path with the fewest edges. With non-negative weights, use **Dijkstra** with a `PriorityQueue`.

```mermaid
flowchart TD
  A{"Shortest path?"} -->|unweighted| B["Level-order BFS, O(V + E)"]
  A -->|non-negative weights| C["Dijkstra + heap, O(E log V)"]
  A -->|negative edges| D["Bellman-Ford, O(V·E)"]
```

### Topological sort and union-find
Topological sort orders tasks that depend on each other. Union-find tells whether two vertices share a group as edges are added.

- Kahn takes in-degree 0 vertices and lowers their neighbours' in-degree.
- Path compression and union by rank make union-find near O(1).
- An edge inside one group creates a cycle.

### Dynamic programming: define dp, then the formula
Use **dynamic programming** when a problem asks for a count, min or max and subproblems repeat. Say what `dp[...]` means in one sentence before writing the formula.

| Problem | `dp` means | Formula |
| --- | --- | --- |
| Climbing stairs | Ways to reach step i | `ways[i-1] + ways[i-2]` |
| Coin change | Fewest coins that make a | `min(dp[a-c] + 1)` |
| 0/1 knapsack | Best value with capacity c | `max(dp[c], dp[c-w] + v)` |

### 0/1 knapsack loops capacity from high to low
Going from high to low, `dp[c - w]` is still the value before this item. Going upward takes one item several times.

```java
for (int i = 0; i < weight.length; i++)
  for (int c = cap; c >= weight[i]; c--)
    dp[c] = Math.max(dp[c],
        dp[c - weight[i]] + value[i]);
```

### Remember
- State the signal, approach and complexity before coding.
- Recursion with memo is easy; filling a table can't overflow the stack.
- Coin change uses `amount + 1` as infinity to avoid overflow.
- Knapsack runs in O(n·C), so a huge C rules it out.
### Interview points
- When do you use BFS or Dijkstra? → BFS without weights, Dijkstra with non-negative weights.
- How do you detect a directed cycle? → Run Kahn; vertices it can't place mean a cycle.
- Why not use greedy for coin change? → With `{1, 3, 4}` for 6, greedy gives 3 coins and the answer is 2.
### Common mistakes
- Marking a cell visited when it leaves the queue instead of when it enters.
- Recursive DFS on a large grid can cause `StackOverflowError`.
- Using Dijkstra with negative edges can give wrong answers.
::::

The problem: with coins of 1, 3 and 4, make 6 using as few coins as possible. Always taking the largest coin (greedy) gives 4, 1, 1, which is three coins, while the answer is two 3s. Greedy often passes the sample test because it is always right for `{1, 5, 10}`. Spend two minutes looking for numbers that break it before you write it.

## Dynamic programming for coin change: define dp[a]

**Dynamic programming (DP) solves each smaller problem once and stores it in a table. Once you define `dp[a]`, the formula follows.**

1. Definition: `dp[a]` is the fewest coins that make `a`.
2. To make 6, the last coin is 1, 3 or 4, leaving 5, 3 or 2: the same problem, only smaller.
3. Formula: try each last coin `c` and take the smallest `dp[a - c] + 1`.

```java
static int coinChange(int[] coins, int amount) {      // {1,3,4}, 6 -> 2
    int[] dp = new int[amount + 1];
    Arrays.fill(dp, amount + 1);                      // "infinity" that survives +1
    dp[0] = 0;
    for (int a = 1; a <= amount; a++)
        for (int c : coins)
            if (c <= a) dp[a] = Math.min(dp[a], dp[a - c] + 1);
    return dp[amount] > amount ? -1 : dp[amount];
}
```

`Integer.MAX_VALUE` plus 1 overflows to a negative number and always wins in `Math.min`. `amount + 1` is enough, because no solution needs more than `amount` coins.

Other DP problems differ only in the definition:

| Problem | `dp` means | Formula |
| --- | --- | --- |
| Longest increasing subsequence (LIS) | `dp[i]`: longest one ending at `i` | `max(dp[j] + 1)` where `nums[j] < nums[i]` |
| Longest common subsequence (LCS) | `dp[i][j]`: LCS of `a[0..i)` and `b[0..j)` | match: diagonal + 1, otherwise `max` of two neighbours |
| Edit distance | `dp[i][j]`: edits to turn `a[0..i)` into `b[0..j)` | match: diagonal, otherwise `1 + min` of three cells |
| Knapsack 0/1 | `dp[c]`: highest value with capacity `c` | `max(dp[c], dp[c - w] + v)`, `c` going down |

If you can't see the order for filling the table, write recursion that remembers its results (memo) first.

## BFS for the shortest path on a grid

**When every step costs the same, use BFS: the first time you reach the target is the shortest path.**

A grid is a graph where each cell connects to its four neighbours. BFS visits every cell 1 step away, then 2 steps, and so on outwards.

| | BFS | DFS |
| --- | --- | --- |
| Shortest path | Yes | No |
| Good for | Finding a path on a grid | Counting connected regions |
| Common mistake | Marking a cell "visited" when it is taken out | `StackOverflowError` from recursion on a big grid, since the depth can equal the number of cells |

Mark a cell as soon as you put it in the queue, or a neighbour has time to add it again.

## Dijkstra when edges have different weights

**When edges have different weights, use Dijkstra: a `PriorityQueue` always gives you the vertex closest to the start.**

With one road of 2 km and another of 50 km, the path with the fewest steps isn't always the shortest.

```java
// PriorityQueue has no "decrease key", so push a new entry and skip the old one when it comes out
PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(x -> x[1]));
pq.offer(new int[]{src, 0});
while (!pq.isEmpty()) {
    int[] cur = pq.poll();
    if (cur[1] > dist[cur[0]]) continue;              // stale entry
    for (int[] e : adj.get(cur[0]))
        if (cur[1] + e[1] < dist[e[0]]) { dist[e[0]] = cur[1] + e[1]; pq.offer(new int[]{e[0], dist[e[0]]}); }
}
```

- Interviewers often ask about `continue`: a shorter path adds a new entry while the old one stays in the heap, so it is skipped when it comes out.
- The complexity is O(E log V).
- Dijkstra needs every cost to be non-negative. With negative edges, use Bellman-Ford.

## Topological sort, union-find and spotting the problem type

**Use topological sort when things depend on each other in order. Use union-find when asked whether two items share a group.**

| Type | Signal | How it works |
| --- | --- | --- |
| Topological sort | "Course A must come before course B" | Take the courses that wait for nothing, cross them off, repeat. If some remain but none can be taken, there is a cycle |
| Union-find | Edges are added over time, asks "same group yet?" | Each question is almost O(1) |

```mermaid
flowchart TD
  Q{"Signal in the problem"} -->|"grid, connected regions"| G["BFS/DFS on a grid"]
  Q -->|"shortest, unweighted"| B["Level-order BFS"]
  Q -->|"shortest, non-negative weights"| D["Dijkstra + PriorityQueue"]
  Q -->|"ordering with dependencies"| T["Topological sort"]
  Q -->|"same group, edges added over time"| U["Union-find"]
  Q -->|"count ways, min, max, repeated subproblems"| P["Dynamic programming"]
```

In the interview, say it in this order: the signal in the problem, the approach, the cost. Trees and heaps, which Dijkstra builds on, are in the [previous post](https://steelreed.com/en/posts/cay-va-heap-cho-phong-van/).

## Exercises

### Exercise 1: Review a grid BFS

The AI wrote a shortest-path BFS and noted "O(R·C), each cell enters the queue once". Counting on an empty 1000×1000 grid gives 1,998,001 enqueues for 1,000,000 cells. Find what is wrong and fix it.

```java
while (!queue.isEmpty()) {
    int[] cur = queue.poll();
    if (visited[cur[0]][cur[1]]) continue;
    visited[cur[0]][cur[1]] = true;
    for (int[] d : DIRS) {
        int r = cur[0] + d[0], c = cur[1] + d[1];
        if (inside(r, c) && grid[r][c] == 0 && !visited[r][c]) queue.offer(new int[]{r, c, cur[2] + 1});
    }
}
```

::::deep[Solution 1]
A cell is only marked when it comes out, so while it is still waiting in the queue, a neighbour puts it in again. On an empty grid nearly every cell goes in twice. The answer is still right; it just takes twice the enqueues and twice the room in the queue.

```java
if (inside(r, c) && grid[r][c] == 0 && !visited[r][c]) {
    visited[r][c] = true;
    queue.offer(new int[]{r, c, cur[2] + 1});
}
```

Remember to mark the start cell before it goes in. After the fix there are exactly 1,000,000 enqueues.

What keeps the AI's version from being much worse is the `continue`. Delete that line and duplicates produce more duplicates: a 14×14 grid, with 196 cells, already takes more than 40 million enqueues.
::::

### Exercise 2: 0/1 knapsack takes one item three times

The problem says "each item at most once", the capacity is W = 10, and there is a single item of weight 3 and value 5. The AI wrote `for (item) for (c = w; c <= W; c++) dp[c] = max(dp[c], dp[c - w] + v)` and gets 15. Why, and how do you fix it?

::::deep[Solution 2]
The `c` loop goes up, so by the time `dp[6]` is computed, `dp[3]` already contains this item: `dp[3] = 5`, `dp[6] = 10`, `dp[9] = 15`. The item is taken three times. Written this way it solves another problem, the one where you may take each item as often as you like.

Turn the loop around: `for (c = W; c >= w; c--)`. Then `dp[c - w]` is still the value from before this item, and the result is 5.
::::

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
