CI has up to 2 billion builds numbered 1 to N; from build B on every build is bad, every build before B is good.

**Task**

Find B with `isBad`, checking at most 40 builds per search. Your code must not read B; the harness uses it to answer `isBad`.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format. Only `firstBad` needs fixing; keep the harness (`BuildChecker`, `main`) as it is.

**Input / Output**

- Input: each line is `N B`.
- Output: for each line, `first bad X`, X the first bad build found.

**Constraints**

- 1 ≤ B ≤ N ≤ 2^31 − 1; at most 100 lines.
