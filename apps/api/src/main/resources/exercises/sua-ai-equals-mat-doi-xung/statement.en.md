The bank pushes payment and refund events; on network errors it resends, so one event can arrive 2–3 times and out of order.

**Task**

Drop duplicate events, keeping the first arrival. Duplicates have the same type, `REF` and `AMOUNT`; a refund is never a duplicate of a payment, even with the same ref and amount.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: each line is `pay REF AMOUNT` or `refund REF AMOUNT`.
- Output: each kept event as `pay REF AMOUNT` / `refund REF AMOUNT` in arrival order, then a last line `net N`: kept payments minus kept refunds.

**Constraints**

- At most 1000 lines; 1 ≤ AMOUNT ≤ 10^9.
