---
title: "How do you detect a cycle in a directed graph, and where does topological sort show up in backend systems?"
level: mid
access: free
order: 200
tags: [graph, topological-sort, dfs]
posts: [do-thi-va-quy-hoach-dong]
related: [graph-bfs-dfs-shortest-path, tree-traversal-dfs-bfs-bst]
---

## Short answer

Use DFS with three states (unvisited / on the stack / done): an edge to a vertex that is still on the stack means a cycle. Or use Kahn's algorithm: repeatedly take vertices with in-degree 0; if some vertices are never taken, there is a cycle. Both are O(V + E) and also produce a topological order — an execution order in which every dependency runs first.

## Deep dive

### Kahn's algorithm

```java
Map<String, Integer> indeg = ...;            // unfinished dependencies
Deque<String> ready = new ArrayDeque<>();
indeg.forEach((v, d) -> { if (d == 0) ready.add(v); });
List<String> order = new ArrayList<>();
while (!ready.isEmpty()) {
    String v = ready.poll();
    order.add(v);
    for (String w : adj.getOrDefault(v, List.of()))
        if (indeg.merge(w, -1, Integer::sum) == 0) ready.add(w);
}
if (order.size() < indeg.size()) throw new IllegalStateException("cycle");
```

Kahn naturally tells you **what can run in parallel**: all vertices sitting in `ready` at the same time are independent of each other.

### Why DFS needs three colours

In a directed graph, reaching an already "done" vertex is not a cycle (just two paths to the same node). Only an edge back to a vertex **in progress** (a back edge) is a cycle. Two colours are only enough for undirected graphs.

### In backend systems

- Build tools: Maven/Gradle module ordering, the Gradle task graph.
- Spring creating beans in dependency order and reporting circular dependencies.
- DB migrations, workflow/DAG engines (Airflow, Temporal), CI pipelines.
- Ordering table inserts/deletes by foreign keys when seeding or purging data.
- Deadlock detection: a cycle in the wait-for graph between transactions.

## Tips & follow-ups

- Follow-up: report the actual cycle to the user? Keep the current DFS path and, on a back edge, slice from that vertex to the end.
- Topological order isn't unique; for a deterministic one (reproducible builds) use a `PriorityQueue` instead of a plain queue.
- **Common misconception:** DFS reaching a visited vertex means a cycle. That only holds for undirected graphs (excluding the parent edge); directed graphs must distinguish "on the stack".
