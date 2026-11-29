The fee per withdrawal depends on the customer tier:

| Tier | Fee (VND) |
| --- | --- |
| `PLATINUM`, `GOLD` | 0 |
| `SILVER` | 1100 |
| `BASIC` | 3300 |

Each stdin line is one withdrawal `TIER AMOUNT` (1 ≤ AMOUNT ≤ 10^10), at most 1000 lines. For each line print `TIER AMOUNT fee=FEE total=AMOUNT+FEE`. A tier missing from the table prints `TIER unknown`.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
