# Money stored and computed as double

`double` is binary floating point (IEEE 754): 0.1 and 0.7 have no exact representation. `0.7 + 0.1` gives `0.7999999999999999`, so a wallet credited 0.7 then 0.1 gets `debit(0.8)` rejected as insufficient funds. The error also accumulates over millions of transactions, and a `double precision` DB column carries the same error.

Fix: use `BigDecimal` (a `numeric(19,2)` column, compare with `compareTo`, build it from a string, never from a `double`), or a `long` in the smallest unit. VND has no minor unit, so a `long` of dong is enough and the fastest.
