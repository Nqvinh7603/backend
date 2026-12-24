---
status: hidden
title: "Design search autocomplete: return the top 5 suggestions in under 100 ms as the user types each letter?"
level: senior
access: pro
order: 630
subtopic: deep-designs
tags: [autocomplete, trie, top-k, search]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [design-realtime-leaderboard, cdn-how-it-works, when-not-to-use-cache]
quiz:
  question: "Autocomplete is slow because every keystroke walks a whole trie subtree to find the 5 most popular suggestions. How do you fix it?"
  options:
    - "Drop the trie and run `LIKE 'abc%'` on a keyword table"
    - "Give the server more RAM so the walk is faster"
    - "Store the top 5 at every prefix node, refreshed periodically"
    - "Call the API on every keystroke without waiting for a pause"
  answer: 2
  why: "Walking a whole subtree per request is expensive. Precomputing the top-k for each prefix turns a query into a single lookup. `LIKE` on a big table still counts and sorts, and calling on every key only adds load."
  wrong:
    - "`LIKE 'abc%'` still has to fetch every keyword matching the prefix and sort by popularity on each keystroke."
    - "The walk is slow because of the number of nodes visited, which costs CPU. More RAM does not reduce that."
    - "Calling on every keystroke only adds requests, each still walking the subtree. Debouncing is what cuts load."
---

## Short answer

Precompute the **top 5 for every prefix** (the first letters typed), so a request is a single lookup. Search frequencies are aggregated **offline** and a new version is pushed periodically.

```mermaid
flowchart TD
  L["Search logs"] --> A["Hourly aggregation job"]
  A --> T["Table prefix → top 5"]
  C["Client: waits 150 ms"] --> S["Suggestion service"]
  S --> T
```

**3 points to say:**

1. Look up a precomputed top-k; never walk the tree on read.
2. The write path is offline, separate from reads.
3. The client debounces and caches results.

## 1. A trie or a prefix table?

Like a dictionary's thumb index: open at "ca" and the 5 most looked-up words are right there, no flipping through the book.

| Option | Fits when |
| --- | --- |
| Trie (letter tree) in RAM | data fits one machine |
| `prefix → top5` table in Redis | many machines read it |
| Elasticsearch completion | you need typo tolerance, many languages |

## 2. How are frequencies updated?

- Log searches to Kafka; an hourly job counts and recomputes the top 5 for affected prefixes.
- Don't update the trie on every search: concurrent writes lock the whole tree.
- Filter banned terms before pushing a new version.

## 3. Cutting load from the client?

- **Debounce** (wait until the user pauses ~150 ms) before calling the API.
- Browser and CDN caching for short prefixes: everyone types "a" and "b".

## Follow-up questions

- **Trending in the last 5 minutes?** Add a real-time counting stream and blend it with the hourly table.
- **Personalisation?** Mix in the user's history in the service, after fetching the shared top.
- **Trap:** "`LIKE 'abc%'` with an index is enough." It still counts and sorts on every keystroke.
