---
title: "How do you store a graph, and why does BFS find the shortest path while DFS doesn't?"
level: junior
access: free
order: 120
tags: [graph, bfs, dijkstra]
posts: [do-thi-va-quy-hoach-dong]
related: [tree-traversal-dfs-bfs-bst, graph-cycle-detection-topological-sort, heap-priorityqueue-top-k]
---

## Short answer

Sparse graphs (most real ones) go in an adjacency list: O(V + E) memory; dense graphs, or when you need O(1) edge checks, use an adjacency matrix at O(V²). On an unweighted graph BFS expands one distance layer at a time, so the first time it reaches a vertex is via a shortest path; DFS dives down an arbitrary branch, so its first visit guarantees nothing. With non-negative weights, use Dijkstra.

## Deep dive

### Representation

| | Adjacency list | Adjacency matrix |
|---|---|---|
| Memory | O(V + E) | O(V²) |
| Check edge u–v | O(deg u) | O(1) |
| Iterate neighbours | O(deg u) | O(V) |

1 million users with 200 friends each: an adjacency list has ~200 million entries; a matrix would need 10¹² cells — not feasible.

### Dijkstra with PriorityQueue

```java
dist[src] = 0; pq.offer(new long[]{0, src});
while (!pq.isEmpty()) {
    long[] cur = pq.poll();
    int u = (int) cur[1];
    if (cur[0] > dist[u]) continue;      // skip stale entry
    for (Edge e : adj.get(u)) {
        long nd = dist[u] + e.w();
        if (nd < dist[e.to()]) { dist[e.to()] = nd; pq.offer(new long[]{nd, e.to()}); }
    }
}
```

Java's `PriorityQueue` has no decrease-key, so when we find a better path we add a new entry instead of updating. The `continue` line skips stale entries so a finalized vertex isn't processed again. Complexity is O((V + E) log V). With negative weights Dijkstra is wrong; use Bellman-Ford.

### In backend systems

Friend-of-friend suggestions (depth-limited BFS), delivery routing (Dijkstra/A*), service dependency analysis.

## Tips & follow-ups

- In BFS, mark `visited` when you **enqueue**, not when you dequeue, to avoid duplicate entries.
- Follow-up: 0/1 edge weights? 0-1 BFS with a deque, O(V + E).
- **Common misconception:** DFS also finds the shortest path if it explores everything. That means enumerating every path, which blows up exponentially.
