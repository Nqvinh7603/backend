The rate source bills per call, so `RateCache` may ask `RateSource` only once per currency.

**Task**

`RateCache` calls `source.load` only when the currency is not cached yet. Each currency must hit the source exactly once, however many threads ask.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format. Only `RateCache` needs fixing; keep the harness (`RateSource`, `race`, `main`) as it is.

**Input / Output**

- Input: the first line is the rate table `USD=25400 EUR=27100 …`; each next line is a command.
- `get CUR`: one thread reads the rate, prints `CUR rate`.
- `race CUR`: two threads read `CUR`, the second starts while the first is inside `source.load`; prints `CUR rateA rateB`.
- At the end the harness prints `loads CUR=n` for every currency that hit the source, in alphabetical order.

**Constraints**

- Every currency asked for is in the rate table.
