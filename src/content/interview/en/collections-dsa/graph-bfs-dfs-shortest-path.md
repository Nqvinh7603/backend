---
title: "How do you store a graph, and why does BFS find the shortest path while DFS doesn't?"
level: mid
access: pro
order: 560
subtopic: algorithms
tier: extended
tags: [graph, bfs, dijkstra]
posts: [do-thi-va-quy-hoach-dong]
related: [tree-traversal-dfs-bfs-bst, graph-cycle-detection-topological-sort, heap-priorityqueue-top-k]
quiz:
  question: "You need the fewest hops between two users in a friend network (unweighted edges). Which algorithm?"
  options:
    - "DFS, because going deep reaches the target faster"
    - "Dijkstra is required, because BFS cannot handle cycles"
    - "Bellman-Ford, because a friend graph has cycles"
    - "BFS, because it explores layer by layer of distance"
  answer: 3
  why: "BFS expands by layers, so the first time it reaches a vertex is via the fewest edges. DFS follows any branch, so the first path it finds may not be shortest; BFS keeps a visited set, so cycles are no problem."
  wrong:
    - "DFS follows an arbitrary branch, so the first path it finds can be much longer than the shortest one."
    - "BFS handles cycles with a visited set. Dijkstra is needed only with weights; here it gives the same result but pays for a heap."
    - "Bellman-Ford is for negative edge weights and far slower. BFS already handles cycles with a visited set."
---

## Short answer

**BFS moves layer by layer of distance**, so the first time it reaches a vertex is the **fewest steps**. **DFS goes deep down one branch**, so it does not guarantee the shortest. With weights, use **Dijkstra**.

```mermaid
flowchart TD
  G["Find shortest path"] --> W{"Weighted edges?"}
  W -->|"No"| B["BFS by layers<br/>O(V + E)"]
  W -->|"Yes, non-negative"| D["Dijkstra + PriorityQueue<br/>O((V + E) log V)"]
  W -->|"Has negatives"| F["Bellman-Ford"]
```

**3 points to say:**

1. Store sparse graphs as adjacency lists.
2. Unweighted: BFS; positive weights: Dijkstra.
3. DFS suits cycle finding and exploring whole branches.

## 1. Why does BFS find the shortest path?

Like dropping a pebble in a pond: ripples spread ring by ring, and the ring that reaches a vertex first is the shortest distance.

```java
Queue<Integer> q = new ArrayDeque<>(List.of(start));
dist.put(start, 0);
while (!q.isEmpty()) { int u = q.poll();
    for (int v : adj.get(u)) if (dist.putIfAbsent(v, dist.get(u) + 1) == null) q.add(v); }
```

## 2. Adjacency list or matrix?

| Storage | Memory | Good when |
|---|---|---|
| Adjacency list | O(V + E) | sparse graphs (friend networks) |
| Adjacency matrix | O(V²) | dense graphs, fast "is there an edge" |

## 3. How does Dijkstra differ from BFS?

It swaps the plain queue for a `PriorityQueue` by distance, always taking the nearest vertex first. Correct only with non-negative weights.

## Follow-up questions

- **Where does a backend use it?** "Friends of friends" suggestions, routing, service dependencies.
- **Does BFS loop forever on cycles?** No, the visited set stops it from revisiting.
- **Trap:** "DFS reaches the target faster, so its path is shorter." The first path DFS finds is not necessarily the shortest.
