After an incident you need p50/p95/p99 latency per endpoint from 5000 lines of access log.

**Task**

Write `normalize` and `percentile`; reading and printing are already there.

**Input / Output**

- Input: each line is a request `METHOD PATH STATUS LATENCY_MS`.
- Output: one line per endpoint, `METHOD PATH count=N p50=A p95=B p99=C errors=E`, in increasing string order of `METHOD PATH`.
- The endpoint is `METHOD` plus the normalised path: drop everything from `?` on, replace each all-digit segment with `{id}`. `GET /orders/123?page=2` belongs to `GET /orders/{id}`.
- Nearest-rank percentile: sort the N latencies ascending; percentile p is element number `ceil(p · N / 100)` (counting from 1).
- An error is a request with STATUS ≥ 500.

**Constraints**

- At most 5000 lines; 100 ≤ STATUS ≤ 599; 0 ≤ LATENCY_MS ≤ 600,000.
