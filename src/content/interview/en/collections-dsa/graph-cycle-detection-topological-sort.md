---
title: "How do you detect a cycle in a directed graph, and where does topological sort show up in backend systems?"
level: mid
access: pro_only
order: 570
subtopic: algorithms
tier: extended
tags: [graph, topological-sort, dfs]
posts: [do-thi-va-quy-hoach-dong]
related: [graph-bfs-dfs-shortest-path, tree-traversal-dfs-bfs-bst]
quiz:
  question: "You run Kahn's algorithm on a dependency graph of migrations. No vertex with in-degree 0 is left, yet some vertices remain. What does that mean?"
  options:
    - "There is a cycle: the remaining vertices depend on each other"
    - "The graph is disconnected; restart Kahn from another vertex"
    - "The topological order is complete; the remaining ones simply run last"
    - "The algorithm is broken, because Kahn only works on trees"
  answer: 0
  why: "Vertices on a cycle always keep incoming edges from each other, so their in-degree never reaches 0. A disconnected graph is fine, because Kahn starts from every in-degree-0 vertex."
  wrong:
    - "Kahn enqueues every in-degree 0 vertex at the start, so a graph with separate components is still fully processed."
    - "The remaining vertices all wait on each other; none can go first, so no valid order exists."
    - "Kahn works on any directed acyclic graph (DAG), not just trees."
---

## Short answer

**Kahn's algorithm**: keep taking vertices **with nothing left that must come first** (in-degree 0); leftover vertices mean **a cycle**. Or **three-colour DFS**. Both are O(V + E) and give a **topological order**.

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

1. Topological order: each task after what it needs.
2. Kahn leaving vertices behind means a cycle.
3. DFS reaching a vertex still on the stack means a cycle.

## 1. How does Kahn's algorithm run?

Like getting dressed: socks before shoes. Whatever needs nothing first goes first; once done, cross it off everyone else's waiting list.

```java
Queue<String> ready = new ArrayDeque<>(nodesWithInDegree0);
while (!ready.isEmpty()) { String u = ready.poll(); order.add(u);
    for (String v : next.get(u)) if (inDeg.merge(v, -1, Integer::sum) == 0) ready.add(v); }
boolean hasCycle = order.size() < nodeCount;
```

## 2. Why does DFS need three colours?

- **White**: not visited.
- **Grey**: on the recursion stack; an edge to a grey vertex means a cycle.
- **Black**: finished; reaching a black vertex is fine, not a cycle.

## 3. Where does a backend meet it?

- Order of migrations, module builds (Maven, Gradle).
- Initializing beans that depend on each other; a cycle is a circular dependency error.
- Job pipelines: which step runs after which.

## Follow-up questions

- **What if the graph is disconnected?** Kahn still works, since it starts from every in-degree-0 vertex.
- **Is the topological order unique?** No, many orders can be valid.
- **Trap:** "Two colours are enough to find a cycle." A directed graph must tell vertices in progress from finished ones.
