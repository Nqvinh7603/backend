A bank charges a fee per withdrawal based on 4 customer tiers.

**Task**

Compute each withdrawal's fee and total from the table:

| Tier | Fee (VND) |
| --- | --- |
| `PLATINUM`, `GOLD` | 0 |
| `SILVER` | 1100 |
| `BASIC` | 3300 |

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: each line is one withdrawal `TIER AMOUNT`.
- Output: each line prints `TIER AMOUNT fee=FEE total=AMOUNT+FEE`; a tier missing from the table prints `TIER unknown`.

**Constraints**

- At most 1000 lines; 1 ≤ AMOUNT ≤ 10^10.
