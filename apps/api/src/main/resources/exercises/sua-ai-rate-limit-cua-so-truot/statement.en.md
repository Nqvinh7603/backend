The API allows each user at most L requests per W seconds, e.g. 5 requests per 60 seconds.

**Task**

A user's request at time t (seconds) is allowed when that user has fewer than L **allowed** requests with a time in `(t − W, t]`; denied requests do not count.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: the first line is `L W`; each next line is `T USER`, T an integer time, never decreasing from line to line.
- Output: for each request, `T USER ALLOW` or `T USER DENY`.

**Constraints**

- 1 ≤ L ≤ 1000; 1 ≤ W ≤ 86400; 0 ≤ T ≤ 10^9; at most 10,000 lines.
