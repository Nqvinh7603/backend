User data is split across N shards. For a username `u`, let `h = u.hashCode()` (Java's standard `String` hash). The shard of `u` is `Math.floorMod(h, N)`: the non-negative remainder of h divided by N, always in `[0, N)` (for example `Math.floorMod(-7, 10) = 3`).

The first stdin line is N (1 ≤ N ≤ 1000). Each following line is a username (letters, digits, `_`, `.`, `-`, spaces; length 1–40), at most 1000 lines.

For each username print `username -> shard`. Finally print one line `counts c0 c1 … c(N−1)`: the number of users per shard.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
