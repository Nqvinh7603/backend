An LRU cache in front of a slow service holds at most N key–value pairs, N up to 1000.

**Task**

When a new key is added to a full cache, drop the **least recently used** key. Both `get` and `put` count as using a key.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: the first line is N; each next line is a command.
- `put K V`: set value V for key K (updates an existing key).
- `get K`: print V, or `miss` if the key is absent.
- `keys`: print `keys` followed by the cached keys, from least to most recently used, separated by single spaces.

**Constraints**

- 1 ≤ N ≤ 1000; at most 10,000 commands.
