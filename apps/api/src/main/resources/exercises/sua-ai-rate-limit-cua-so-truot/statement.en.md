The API allows each user at most L requests per W seconds. A user's request at time t (seconds) is allowed when that user has fewer than L **allowed** requests with a time in `(t − W, t]`; denied requests do not count.

The first stdin line is `L W` (1 ≤ L ≤ 1000, 1 ≤ W ≤ 86400). Each following line is `T USER`: an integer time 0 ≤ T ≤ 10^9, never decreasing from line to line. At most 10,000 lines.

For each request print `T USER ALLOW` or `T USER DENY`.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
