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

Precompute the top 5 suggestions for every prefix (the letters typed so far), so each request is a single lookup. A background job refreshes the table from search logs.

```mermaid
flowchart TD
  L["Search logs"] --> A["Hourly aggregation job"]
  A --> T["Table prefix → top 5"]
  C["Client: waits 150 ms"] --> S["Suggestion service"]
  S --> T
```

**3 points to say:**

1. Look up a precomputed top 5; never walk the tree.
2. Keep writes separate from reads.
3. The client debounces and caches results.

## 1. Storing the top 5 for every prefix

A user types "ca", and tens of thousands of keywords may start that way. If you only now walk the whole "ca" branch of a trie (a letter tree) and sort by popularity, the shorter the prefix, the slower the answer.

Start with a `prefix → top5` table in Redis, since many instances can share it and a new version is easy to swap in. A trie in RAM saves a network call, but the data must fit one machine. If suggestions must survive typos, use Elasticsearch's completion suggester.

## 2. An hourly job recomputes frequencies from search logs

Every search is logged to Kafka. Once an hour a job counts them, filters banned terms and updates only the prefixes that changed.

Don't update the trie during the search itself. Many requests bumping counters on nodes near the root would compete for the same locks and slow down the readers too.

## 3. A 150 ms debounce and CDN caching for short prefixes

Typing "camera" takes 6 keystrokes. The client waits until the user has paused for about 150 ms before calling the API (debounce), so typing it in one go sends a single request. Results for short prefixes such as "a" or "b" are the same for everyone, so cache them in the browser and the CDN.

## Follow-up questions

- **What about a term that took off in the last 5 minutes?** Add a real-time counting stream and blend it with the hourly table.
- **How do you personalise?** Fetch the shared top first, then mix in the user's history in the service.
- **Trap:** `LIKE 'abc%'` is still slow for short prefixes even with an index. The index finds the matching terms, but the database must read all of them and sort by popularity on every keystroke.
