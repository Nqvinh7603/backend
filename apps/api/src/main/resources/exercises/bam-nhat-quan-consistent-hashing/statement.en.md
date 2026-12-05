A cache cluster has 50 nodes; adding or removing one node may move only a small share of the keys.

**Task**

Write `HashRing`: a consistent hashing ring that spreads keys over the nodes. `hash(s)` (CRC32 of the UTF-8 string, a value in `[0, 2^32)`) is already provided.

**Input / Output**

- Input: the first line is V (virtual nodes per node). Each next line is a command: `add NODE` (add a node not on the ring), `remove NODE` (remove a node on the ring) or `get KEY`.
- Output: each `get` prints `KEY -> NODE`, or `KEY -> none` when the ring is empty.
- Each node puts V points at `hash(node + "#" + i)`, i = 0 … V − 1.
- Key `k` belongs to the node owning the first point with position ≥ `hash(k)`; if there is none, wrap around to the smallest point.

**Constraints**

- 1 ≤ V ≤ 200; at most 2000 commands and 50 nodes.
- No two points share a position.
