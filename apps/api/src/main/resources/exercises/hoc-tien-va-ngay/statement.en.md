A credit card charges a 1.5% fee on each month's total. You want to check the number on your statement, down to the last dong.

**Task**

Write two methods. `totalOf(expenses, month)` returns the total of the expenses in exactly that month of that year. `feeOf(total, percent)` returns the fee rounded to a whole dong, with half a dong or more rounded up.

**Input / Output**

- Input: the month (`2026-12`), the fee percentage (`1.5`), the number of expenses. Each expense takes two lines: date (`2026-12-03`), amount.
- Output: two lines, the total (`Tổng`) and the fee (`Phí`). Reading and printing are already there.

**Constraints**

- 0 to 50 expenses; amounts from 1 to 2,000,000,000, and the total can go beyond the range of `int`; the percentage is 0 to 100 with at most 2 decimal places.
