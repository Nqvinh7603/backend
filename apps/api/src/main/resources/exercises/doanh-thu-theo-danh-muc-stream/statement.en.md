The end-of-day report adds up the revenue of 2,000 order lines per category.

**Task**

Write `revenueByCategory`: count only `PAID` orders, group them by category, add up the amounts, then sort. Reading and printing are already there.

**Input / Output**

- Input: each line is an order `ORDER_ID CATEGORY STATUS AMOUNT`. STATUS is `PAID`, `CANCELLED` or `REFUNDED`.
- Output: one line `CATEGORY TOTAL` per category, largest total first; equal totals go in increasing order of category name.
- A category with no `PAID` order is not printed. With no `PAID` order at all, print `empty`.

**Constraints**

- At most 2,000 lines, possibly none; 1 ≤ AMOUNT ≤ 1,000,000,000 (dong).
