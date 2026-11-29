---
title: "How do you store a graph, and why does BFS find the shortest path while DFS doesn't?"
level: junior
access: free
order: 550
subtopic: algorithms
tags: [graph, bfs, dijkstra]
posts: [do-thi-va-quy-hoach-dong]
related: [tree-traversal-dfs-bfs-bst, graph-cycle-detection-topological-sort, heap-priorityqueue-top-k]
---

## Short answer

Sparse graphs (most real-world graphs) are stored as an **adjacency list**: O(V + E) memory; dense graphs, or when you need O(1) edge checks, use an **adjacency matrix** O(V²). On an unweighted graph, **BFS expands layer by layer of distance**, so the first time it reaches a vertex is the shortest path; **DFS dives down an arbitrary branch** and gives no such guarantee. With non-negative weights use **Dijkstra**.

## 1. Adjacency list or matrix?

| Criterion | Adjacency list | Adjacency matrix |
|---|---|---|
| Memory | O(V + E) | O(V²) |
| Check edge u–v | O(degree of u) | O(1) |
| Iterate neighbors | O(degree of u) | O(V) |

1 million users with 200 friends each: the list has ~200 million entries; a matrix needs 10¹² cells, not feasible.

## 2. Why does BFS find the shortest path?

- BFS visits every vertex 1 step from the source, then 2 steps, then 3...
- A vertex first reached in layer k has no path shorter than k.
- DFS may wander far before reaching a vertex; to be sure of the shortest you'd have to enumerate every path.

Mark `visited` when **enqueuing**, not when dequeuing, to avoid duplicates.

## 3. How do you write Dijkstra with a `PriorityQueue`?

```java
dist[src] = 0; pq.offer(new long[]{0, src});
while (!pq.isEmpty()) {
    long[] cur = pq.poll();
    int u = (int) cur[1];
    if (cur[0] > dist[u]) continue;      // skip a stale entry
    for (Edge e : adj.get(u)) {
        long nd = dist[u] + e.w();
        if (nd < dist[e.to()]) { dist[e.to()] = nd; pq.offer(new long[]{nd, e.to()}); }
    }
}
```

- Java's `PriorityQueue` **has no decrease-key**, so on a better path you add a new entry.
- The `continue` skips stale entries so finalized vertices aren't processed again.
- Complexity **O((V + E) log V)**. With negative weights Dijkstra is wrong; use **Bellman-Ford**.

## 4. Where does a backend use this?

- **Friend-of-friend suggestions**: depth-limited BFS.
- **Delivery routing**: Dijkstra/A*.
- **Dependency analysis** between services.

## Summary

- Sparse graphs: adjacency list; dense: matrix.
- Unweighted: BFS gives shortest paths.
- Non-negative weights: Dijkstra, O((V + E) log V).
- Negative weights: Bellman-Ford.

## Follow-up questions

- **Weights of only 0 or 1?** 0-1 BFS with a deque: 0-edges push front, 1-edges push back, O(V + E).
- **How much memory does BFS use?** O(V) for the queue and `visited`; on social graphs limit the depth.
- **Trap:** "DFS also finds the shortest path if it explores everything." It must enumerate every path, which explodes exponentially.
