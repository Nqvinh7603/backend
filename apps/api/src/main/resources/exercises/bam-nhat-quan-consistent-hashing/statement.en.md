Write `HashRing`: a consistent hashing ring that spreads keys over cache nodes. `hash(s)` is the CRC32 of the UTF-8 string (already provided), a value in `[0, 2^32)`.

- Each node puts V points (virtual nodes) on the ring, at positions `hash(node + "#" + i)` for i = 0 … V − 1.
- Key `k` belongs to the node owning the first point with position ≥ `hash(k)`; if there is none, wrap around to the smallest point.
- Tests guarantee no two points share a position.

The first stdin line is V (1 ≤ V ≤ 200). Each following line is a command (at most 2000 commands, at most 50 nodes):

- `add NODE`: add a node (not yet on the ring);
- `remove NODE`: remove a node (currently on the ring);
- `get KEY`: print `KEY -> NODE`, or `KEY -> none` when the ring is empty.
