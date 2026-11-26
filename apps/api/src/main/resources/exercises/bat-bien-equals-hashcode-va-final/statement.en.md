Each stdin line is an amount `amount currency`, e.g. `100.00 VND` or `100.0 vnd`. Two amounts are **equal** when they have the same value (after rounding to 2 decimals, `HALF_UP`) and the same currency (case-insensitive).

Finish the `Money` value object (immutable, `equals` and `hashCode` agreeing) so the `LinkedHashSet<Money>` in `main` counts correctly.

Print the number of distinct amounts, then each one in order of first appearance, formatted `100.00 VND`.

Limits: up to 50,000 lines; values within ±10^15.
