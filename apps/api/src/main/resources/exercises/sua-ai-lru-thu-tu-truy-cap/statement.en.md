An LRU cache holds at most N key–value pairs. When a new key is added to a full cache, the cache drops the **least recently used** key. Both `get` and `put` count as using a key.

The first stdin line is N (1 ≤ N ≤ 1000). Each following line is a command (at most 10,000):

- `put K V`: set value V for key K (updates an existing key);
- `get K`: print V, or `miss` if the key is not in the cache;
- `keys`: print `keys` followed by the keys in the cache, from least to most recently used, separated by single spaces.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
