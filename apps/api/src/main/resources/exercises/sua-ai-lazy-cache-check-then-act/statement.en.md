`RateCache` keeps exchange rates per currency and only asks `RateSource` (slow, billed per call) when a currency is not cached yet. The first stdin line is the rate table `USD=25400 EUR=27100 …`. Each following line is a command:

- `get CUR`: one thread reads the rate, prints `CUR rate`;
- `race CUR`: two threads read `CUR`, the second starts while the first is inside `source.load`; prints `CUR rateA rateB`.

At the end the harness prints `loads CUR=n` for every currency that hit the source, in alphabetical order. Each currency must hit the source exactly once, however many threads ask.

An AI wrote the code below. The examples pass, but some hidden tests fail. Only `RateCache` needs fixing; keep the harness (`RateSource`, `race`, `main`) as it is.
