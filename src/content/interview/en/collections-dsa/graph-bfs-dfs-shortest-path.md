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

BFS explores in layers of distance, so it first reaches a vertex through the fewest edges. DFS follows one branch to its end first, so it gives no such guarantee.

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

## 1. BFS finishes every vertex 1 step away before going 2 steps

An is friends with Binh and Chi, and Binh is also friends with Chi. Looking for a path from An to Chi, DFS may turn to Binh first and return An → Binh → Chi, two steps. BFS checks all of An's direct friends first, so it meets Chi at step one.

```java
Queue<Integer> q = new ArrayDeque<>(List.of(start));
dist.put(start, 0);
while (!q.isEmpty()) { int u = q.poll();
    for (int v : adj.get(u)) if (dist.putIfAbsent(v, dist.get(u) + 1) == null) q.add(v); }
```

`dist` holds the distance and also marks a vertex as visited. Anything already in `dist` never enters the queue again.

## 2. Store a friend network as adjacency lists

An adjacency list keeps, for each vertex, the vertices it connects to, and costs O(V + E). An adjacency matrix is a V × V table and costs O(V²): a million users need 10¹² cells even if each has a few hundred friends. A matrix pays off only when the graph is small and dense and you keep asking "are these two connected", since each lookup is O(1).

## 3. With weighted edges, switch to Dijkstra

The direct road from A to C is 10 km, while going through B is 3 + 4 = 7 km. BFS only counts edges, so it picks the 10 km road. Dijkstra replaces the queue with a `PriorityQueue` ordered by total distance and always takes the nearest vertex first. It is correct only with non-negative weights; for negative edges use Bellman-Ford.

## Follow-up questions

- **Where does a backend use it?** "Friends of friends" suggestions, routing, service dependencies.
- **Does BFS loop forever on cycles?** No, the visited set stops it from revisiting.
- **Trap:** Stop DFS at the first path it finds and you may well return a detour. To be sure of the shortest, DFS has to try every path.
