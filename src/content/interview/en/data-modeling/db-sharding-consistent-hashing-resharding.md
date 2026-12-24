---
title: "How do you reshard when adding shards, and how do consistent hashing and virtual nodes help?"
level: senior
access: max
order: 640
subtopic: partition-sharding
tags: [sharding, consistent-hashing, resharding]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, partition-vs-sharding]
quiz:
  question: "Data is split by `hash(key) % 8`; you grow to 12 machines and switch to `% 12`. How much data must move?"
  options:
    - "Only about 1/3 of keys, those going to the 4 new machines"
    - "No key moves; the new machines only get new keys"
    - "Most keys, about 2/3, land on a different machine and must move"
    - "Only keys on the fullest machine are moved off"
  answer: 2
  why: "With modulo, changing N gives most keys a different result (8 → 12 moves about 2/3). The 1/3 figure belongs to consistent hashing, which moves only what the new machines take."
  wrong:
    - "1/3 is the figure for consistent hashing. With modulo, going from `% 8` to `% 12` gives about 2/3 of keys a new result."
    - "The new formula applies to old keys too: reading one with `% 12` looks on another machine, so the data has to follow."
    - "Modulo knows nothing about how full a machine is; a key's home depends only on `hash(key) % N`."
---

## Short answer

With `hash % N`, **changing N moves most keys**. The practical way: **pre-split into many logical shards** and move whole blocks. **Consistent hashing** moves only about **1/(N+1)** of keys when adding a machine.

```mermaid
flowchart TD
  K["key"] -->|"hash % 1024"| L["Logical shard"]
  L -->|"mapping"| M["Physical machine"]
  M -->|"add machine"| X["Move whole<br/>logical shards"]
```

**3 points to say:**

1. With `% N`, changing N reshuffles almost everything.
2. Pre-split into 1,024 logical shards.
3. Virtual nodes even out the load.

## 1. Why is `hash % N` hard to scale?

Like assigning students to classes by "student number mod number of classes": open one more class and nearly the whole school changes class.

| Change in machines | Keys that move |
|---|---|
| 8 → 12 with `% N` | about 2/3 |
| Consistent hashing, N → N+1 | about 1/(N+1) |

## 2. How do you reshard 8 → 12 with logical shards?

1. `logical = hash(user_id) % 1024`; each machine starts with 128 logical shards.
2. Pick about 1/3 of the logical shards to move to the 4 new machines; copy with snapshot + CDC (reading the change log).
3. Cut over group by group: block writes for a few seconds, wait to catch up, update the mapping, reopen writes.

## 3. How do consistent hashing and virtual nodes work?

- Machines and keys are hashed onto a **ring**; a key belongs to the first machine clockwise.
- Adding a machine: only keys in its arc of the ring move to it.
- **Virtual nodes**: each real machine becomes many points on the ring, so load is more even and a dead machine's share spreads across many machines.

## Follow-up questions

- **How many logical shards?** Plenty from the start (a power of 2): cheap now, saves you later.
- **What about a hot key?** Consistent hashing spreads keys evenly, not load when one key is hot.
- **Trap:** "Consistent hashing eliminates data movement." It only reduces how much moves.
