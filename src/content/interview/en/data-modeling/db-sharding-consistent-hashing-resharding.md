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

With `hash % N`, changing N moves most keys. In practice, pre-split into many logical shards and move whole blocks. Consistent hashing moves only about 1/(N+1) of the keys when you add one machine.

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

## 1. `hash % N`: changing N moves most keys

With 8 machines, a key with hash 13 lives on machine 5 because 13 % 8 = 5. Grow to 12 and the formula becomes `% 12`, so it belongs on machine 1.

In every 24 consecutive hash values, only 8 keep their machine. The other 2/3 have to move, though the 4 new machines only need 1/3.

## 2. Pre-splitting into 1,024 logical shards

Use `logical = hash(user_id) % 1024` and never change the 1,024. A mapping records which machine holds which logical shard; with 8 machines, each holds 128. Growing to 12 goes in order:

1. Pick about 1/3 of the logical shards for the 4 new machines.
2. Copy them with a snapshot, then run CDC (reading the change log).
3. One group at a time: block writes for a few seconds, wait to catch up, update the mapping, reopen writes.

For a database, prefer this approach, because you decide which block moves and when.

## 3. The hash ring and virtual nodes

Consistent hashing puts both machines and keys on a ring, and a key belongs to the first machine clockwise. A ninth machine only takes the keys in the arc just before it, 1/9 of the total on average.

With one point per machine, the arcs come out very uneven. Virtual nodes give each machine many points on the ring, so load is more even, and when a machine dies its share spreads over many others.

## Follow-up questions

- **How many logical shards?** More than you need from the start, because raising the number later means rehashing.
- **What about a hot key?** Consistent hashing doesn't help; one hot key still lands on one machine.
- **Trap:** Thinking consistent hashing means no data has to move. A new machine still has to copy its share, which can clog the system just when you're short of machines.
