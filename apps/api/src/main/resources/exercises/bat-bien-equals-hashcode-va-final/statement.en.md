A payment batch holds up to 50,000 amounts, and the same amount can be written several ways (`100.00 VND`, `100 vnd`).

**Task**

Finish the `Money` value object (immutable, `equals` and `hashCode` agreeing) so the `LinkedHashSet<Money>` in `main` counts correctly.

**Input / Output**

- Input: each line is `amount currency`, e.g. `100.0 vnd`.
- Output: the number of distinct amounts, then each one in order of first appearance, formatted `100.00 VND`.
- Two amounts are equal when they have the same value after rounding to 2 decimals (`HALF_UP`) and the same currency (case-insensitive).

**Constraints**

- At most 50,000 lines; values within ±10^15.
