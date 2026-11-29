A shop in Vietnam closes its revenue per day in Vietnam time (`Asia/Ho_Chi_Minh`, UTC+7). Each stdin line is a transaction `INSTANT AMOUNT`: `INSTANT` is an ISO-8601 moment in UTC (for example `2026-03-01T09:15:00Z`), `AMOUNT` an integer 1 ≤ AMOUNT ≤ 10^9. At most 1000 lines.

For each day (Vietnam time) with transactions, in increasing date order, print `YYYY-MM-DD total=T count=C`.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
