The bank pushes payment and refund events; on network errors it resends, so the same event can arrive several times, and events can arrive out of order. Each stdin line is `pay REF AMOUNT` or `refund REF AMOUNT` (1 ≤ AMOUNT ≤ 10^9), at most 1000 lines.

Two events are duplicates when they have the same type, the same `REF` and the same `AMOUNT`. A refund is never a duplicate of a payment, even with the same ref and amount.

Print each kept event (its first arrival) as `pay REF AMOUNT` / `refund REF AMOUNT` in arrival order, then a last line `net N`: total payments minus total refunds over the kept events.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
