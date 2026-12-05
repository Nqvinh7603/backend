A shop in Vietnam closes its revenue per day in Vietnam time (`Asia/Ho_Chi_Minh`, UTC+7), about 1000 transactions per period.

**Task**

Group the revenue by Vietnam-time day.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: each line is `INSTANT AMOUNT`; `INSTANT` is an ISO-8601 moment in UTC (e.g. `2026-03-01T09:15:00Z`).
- Output: one line per day with transactions, `YYYY-MM-DD total=T count=C`, in increasing date order.

**Constraints**

- At most 1000 lines; AMOUNT is an integer, 1 ≤ AMOUNT ≤ 10^9.
