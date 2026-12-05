User data is split across N shards (N up to 1000) by the hash of the username.

**Task**

For a username `u`, let `h = u.hashCode()` (Java's standard `String` hash). The shard of `u` is `Math.floorMod(h, N)`: the non-negative remainder of h divided by N, always in `[0, N)` (e.g. `Math.floorMod(-7, 10) = 3`).

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: the first line is N; each next line is a username.
- Output: `username -> shard` per username, then one line `counts c0 c1 … c(N−1)`: users per shard.

**Constraints**

- 1 ≤ N ≤ 1000; at most 1000 usernames.
- Usernames are 1–40 characters: letters, digits, `_`, `.`, `-`, spaces.
