The tracker holds 100 expenses for the whole year. You want to know which food items cost the most, and what food cost in total.

**Task**

Write two methods with streams. `top(all, category, k)` returns at most `k` of the most expensive expenses in the category, largest first. `totalOf(all, category)` returns the total amount of the category.

**Input / Output**

- Input: the category name, then `k`, then the number of expenses. Each expense takes three lines: note, category name, amount.
- Output: one line per expense, then the total (`Tổng`). Reading and printing are already there.
- When two amounts are equal, the expense entered first comes first.

**Constraints**

- 0 to 100 expenses; `k` from 1 to 10; amounts from 1 to 1,000,000,000. The total can go beyond the range of `int`.
