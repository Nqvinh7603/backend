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

Kahn's algorithm keeps taking vertices with in-degree 0, meaning nothing is left that must come before them. If some vertices remain at the end, the graph has a cycle.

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

## 1. Kahn works out the build order of three modules

Module `web` needs `service`, and `service` needs `repo`. In-degree counts the modules that must be built first, so `repo` has 0 and comes out first. That drops `service` to 0, and `web` follows.

```java
Queue<String> ready = new ArrayDeque<>(nodesWithInDegree0);
while (!ready.isEmpty()) { String u = ready.poll(); order.add(u);
    for (String v : next.get(u)) if (inDeg.merge(v, -1, Integer::sum) == 0) ready.add(v); }
boolean hasCycle = order.size() < nodeCount;
```

Now make `repo` depend on `web`. All three have in-degree 1, the queue is empty from the start, and `order` holds 0 of 3 modules: that is a cycle. Each vertex and edge is looked at once, so the cost is O(V + E).

## 2. Three-colour DFS separates vertices in progress from finished ones

DFS finds cycles in O(V + E) too. White means not visited, grey means still on the recursion stack, black means finished. Following an edge to a grey vertex means you are back on the path you are walking, so there is a cycle. Reaching a black vertex is fine, because two branches may point to the same vertex.

## 3. Maven, Spring and job pipelines all need a topological order

Maven and Gradle order modules this way and stop the build on a cycle. Spring must create a bean's dependencies first; when two beans need each other through their constructors, the application fails to start with a circular reference error. Job pipelines such as Airflow also require a graph without cycles. Flyway doesn't need any of this, since it runs migrations by version number.

## Follow-up questions

- **What if the graph is disconnected?** Kahn still works, since it starts from every in-degree-0 vertex.
- **Is the topological order unique?** No, many orders can be valid.
- **Trap:** A DFS that only marks "visited" reports a false cycle when A points to B and C, and both point to D.
