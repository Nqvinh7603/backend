After an incident you need latency per endpoint from the access log. Each stdin line is a request `METHOD PATH STATUS LATENCY_MS` (STATUS 100–599, 0 ≤ LATENCY_MS ≤ 600,000), at most 5000 lines.

- The endpoint is `METHOD` plus the normalised path: drop everything from `?` on, and replace each all-digit segment with `{id}`. `GET /orders/123?page=2` belongs to `GET /orders/{id}`.
- Percentiles use nearest-rank: sort the N latencies ascending; percentile p is element number `ceil(p · N / 100)` (counting from 1).
- An error is a request with STATUS ≥ 500.

Print one line per endpoint, `METHOD PATH count=N p50=A p95=B p99=C errors=E`, in increasing string order of `METHOD PATH`.

Write `normalize` and `percentile`; reading and printing are already there.
