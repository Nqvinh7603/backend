Each stdin line is a transfer `TIER amount` (VND), e.g. `PREMIUM 200000`. Fees by tier:

| Tier | Fee |
|---|---|
| `STANDARD` | flat 1100 |
| `PREMIUM` | 0.5% of the amount, rounded to 2 decimals `HALF_UP` |
| `VIP` | 0 |

For each transfer print `TIER amount fee total` (every number with exactly 2 decimals). The last line is `FEE total`, the sum of all fees collected.

Pick the fee with polymorphism: each constant of `enum Tier` carries a `FeePolicy`; no `switch`/`if` on the tier. An unknown tier or an amount ≤ 0 prints `REJECTED <original line>` and is skipped.
