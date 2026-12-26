Three sources push orders in and four workers process them. The queue must be bounded, or slow workers would let it eat all the memory.

**Task**

Write `run(sources, consumers, capacity, handler)`: one producer thread per source and exactly `consumers` threads calling `handler.handle`, joined by a `BlockingQueue` that holds at most `capacity` orders. When every order is processed and every thread has stopped, return the `Report`.

**Input / Output**

- Input: the first line is the number of consumers and the capacity. Each following line is a source: a list of amounts. A negative amount is an order for which `handle` throws a `RuntimeException`.
- `handle` returns the amount collected. An order that throws counts as `failed`, adds no money and must not stop its worker.
- Output: `done`, `failed`, `total`, then two harness checks: `consumers ok` when enough workers run at the same time, and `backlog ok` when the orders taken from the sources but not yet processed never exceed `capacity + sources + consumers`.
- A producer calls `next()` only when it is about to put that order in the queue.

**Constraints**

- 1 to 4 sources with 0 to 1,000 orders each; 1 ≤ consumers ≤ 8; 1 ≤ capacity ≤ 100; amounts ≤ 10^9.
