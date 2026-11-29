CI has builds numbered 1 to N. From some build B on, every build is bad; every build before B is good. Checking a build costs one long test run, so a search may check at most 40 builds (`isBad`).

Each stdin line is `N B` (1 ≤ B ≤ N ≤ 2^31 − 1), at most 100 lines. The harness uses B to answer `isBad`; your code must not read B. For each line print `first bad X`, X the first bad build found.

An AI wrote the code below. The examples pass, but some hidden tests fail. Only `firstBad` needs fixing; keep the harness (`BuildChecker`, `main`) as it is.
