User data is split across N shards. For a username `u`, let `h = u.hashCode()` (Java's standard `String` hash). The shard of `u` is `|h| mod N`, where |h| is the exact absolute value (|−2^31| = 2^31).

The first stdin line is N (1 ≤ N ≤ 1000). Each following line is a username (letters, digits, `_`, `.`, `-`, spaces; length 1–40), at most 1000 lines.

For each username print `username -> shard`. Finally print one line `counts c0 c1 … c(N−1)`: the number of users per shard.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
