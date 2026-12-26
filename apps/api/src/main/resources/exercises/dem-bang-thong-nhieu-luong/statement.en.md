An API gateway adds up the bytes sent for each endpoint. Every request runs on its own thread, so two threads can write at the same time.

**Task**

Write `TrafficMeter`: `add` adds `response.bytes()` to the endpoint's total, and `total` returns the current total (0 if there is none). When two threads call `add` at once, for the same endpoint or different ones, no write may be lost.

**Input / Output**

- Input: one command per line.
- `one ENDPOINT=BYTES`: a single thread calls `add`.
- `both E1=B1 E2=B2`: two threads call `add` at the same time.
- Output: one line `ENDPOINT TOTAL` per endpoint seen, in increasing order of name.
- The harness makes the two threads meet in `response.bytes()` and `Endpoint.equals`, so unsafe code is wrong on every run. `Endpoint.hashCode` returns the same number on purpose: slower, but still valid.

**Constraints**

- At most 100 commands, of which at most 5 are `both`; at most 6 endpoints; 1 ≤ BYTES ≤ 10^12.
