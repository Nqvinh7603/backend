A money transfer gateway charges fees by 3 customer tiers, and new tiers are coming.

**Task**

Compute each transfer's fee with polymorphism: each constant of `enum Tier` carries a `FeePolicy`; no `switch`/`if` on the tier.

| Tier | Fee |
|---|---|
| `STANDARD` | flat 1100 |
| `PREMIUM` | 0.5% of the amount, rounded to 2 decimals `HALF_UP` |
| `VIP` | 0 |

**Input / Output**

- Input: each line is a transfer `TIER amount` (VND), e.g. `PREMIUM 200000`.
- Output: each transfer prints `TIER amount fee total`; the last line `FEE total` is the sum of all fees collected. Every number has exactly 2 decimals.
- Unknown tier (tier names are case-sensitive), an amount that is not a number or is ≤ 0: print `REJECTED <original line>` and skip it.

**Constraints**

- Only the 3 tiers in the table exist; amounts are decimals.
