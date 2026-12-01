---
title: "How do you detect a cycle in a directed graph, and where does topological sort show up in backend systems?"
level: mid
access: free
order: 570
subtopic: algorithms
tags: [graph, topological-sort, dfs]
posts: [do-thi-va-quy-hoach-dong]
related: [graph-bfs-dfs-shortest-path, tree-traversal-dfs-bfs-bst]
---

## Short answer

Use **three-state DFS**: an edge to a vertex **still on the stack** means a cycle; or **Kahn's algorithm**: keep taking vertices with **in-degree 0**, and any vertex left over means a cycle. Both are O(V + E) and also produce a **topological order**.

```mermaid
flowchart TD
  A["Compute in-degree<br/>of every vertex"] --> Q["Queue vertices<br/>with in-degree 0"]
  Q --> P["Emit a vertex<br/>decrement neighbors"]
  P -->|"neighbor hits 0"| Q
  P --> C{"Emitted all V?"}
  C -->|"Yes"| T["Topological order"]
  C -->|"No"| X["Cycle exists"]
```

**3 points to say:**

1. **Three-color DFS** (unvisited / on stack / done): a **back edge** to a vertex on the stack is a cycle.
2. **Kahn**: keep taking **in-degree 0** vertices; leftovers mean a cycle; both are **O(V + E)** and yield a **topological order**.
3. Kahn also shows which steps **can run in parallel**: vertices that reach in-degree 0 together don't depend on each other.

## 1. How do you write Kahn's algorithm?

```java
Map<String, Integer> indeg = ...;            // unfinished dependency count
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

Kahn also shows **what can run in parallel**: vertices in `ready` at the same time don't depend on each other.

## 2. Why does DFS need three colors?

- **Directed graphs**: meeting a "done" vertex again is **not** a cycle, just two paths to the same vertex.
- Only a **back edge** (to a vertex still being processed) is a cycle.
- **Two colors** are enough only for undirected graphs.

## 3. Where does a backend meet topological sort?

- **Build tools**: Maven/Gradle module ordering, the Gradle task graph.
- **Spring**: creating beans in dependency order, reporting circular dependencies.
- **DB migrations, workflow/DAG engines** (Airflow, Temporal), CI pipelines.
- **Foreign keys**: insert/delete order of tables when seeding or deleting data.
- **Deadlock detection**: a cycle in the wait-for graph between transactions.

## Follow-up questions

- **How do you report the actual cycle?** DFS keeps the current path; on a back edge, cut the slice from that vertex to the end.
- **Is the topological order unique?** No; for a stable order (reproducible builds) use a `PriorityQueue` instead of a queue.
- **Trap:** "DFS meeting a visited vertex means a cycle." Only for undirected graphs (excluding the edge to the parent); directed graphs must distinguish "on the stack".
