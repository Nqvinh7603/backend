This is step 5 of the expense tracker project: join the pieces into one program that takes commands.

**Task**

Write the three methods `add`, `list` and `report`. The loop that reads commands, the enum `Category` and the record `Expense` are already there.

**Input / Output**

- Input: one command per line, until the input ends.
- `add 2026-12-01 FOOD 45000 Phở bò`: record the expense and print `Đã ghi: Phở bò` (saved). If the date, category or amount is wrong, or the amount is not above 0, record nothing and print `Không ghi được: ` (could not save) followed by everything after the word `add`.
- `list`: one line per expense, `01/12/2026 | FOOD | 45000 | Phở bò`, oldest date first, and in the order entered on the same date. An empty tracker prints `Chưa có khoản nào` (no expenses yet).
- `report 2026-12`: one line `FOOD: 45000` for each category with expenses that month, in enum order, then `Tổng: 45000` (total).

**Constraints**

- At most 100 commands; every `add` has all four parts; the month after `report` is always valid; each amount is at most 2,000,000,000.
