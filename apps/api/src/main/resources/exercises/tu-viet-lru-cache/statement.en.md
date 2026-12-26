A product service keeps at most 15,000 entries in memory. When it is full, the **least recently used** entry is dropped.

**Task**

Write `LruCache` with a `HashMap` and a doubly linked list, with `get` and `put` both O(1). The point is to build it yourself: do not use `LinkedHashMap`.

**Input / Output**

- Input: the first line is the capacity C. Each following line is a command.
- `get KEY`: print the value, or `miss`. A hit counts as a use.
- `put KEY VALUE`: add or overwrite; prints nothing. Both count as a use. Only adding a new key to a full cache drops the least recently used entry.
- `size`: print `size N`, where N is the number of entries held.

**Constraints**

- 1 ≤ C ≤ 15,000; at most 40,000 commands, which must finish within 2 seconds.
