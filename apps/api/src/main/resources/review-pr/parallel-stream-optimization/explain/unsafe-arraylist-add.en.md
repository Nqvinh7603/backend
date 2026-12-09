# Parallel threads add to a plain ArrayList

`forEach` on a parallel stream runs `rows.add(...)` from several threads at once, and `ArrayList.add` is not thread-safe: two threads read the same `size`, write the same slot and one row disappears. Pre-sizing only avoids the resize; it does not make `add` safe. On 5,000 invoices the CSV can come out with 4,990 lines, a smaller total and no exception, and the rows are no longer ordered by invoice number. A 300-invoice test can pass by luck.

Fix: let the stream collect the results, which is thread-safe and keeps encounter order even in parallel: `invoices.stream().map(this::toRow).toList()` (with `parallelStream()` the list is the same). Never mutate shared state from `forEach` on a parallel stream.
