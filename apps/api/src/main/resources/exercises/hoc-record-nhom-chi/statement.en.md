At the end of the month you want to see where the money went: food, getting around or books. Each expense is a record `Expense`, and its category is the enum `Category`.

**Task**

Write the method `totalOf(expenses, category)`: return the total amount of the expenses that belong to `category`.

**Input / Output**

- Input: the first line is the number of expenses. Each expense takes three lines: note, category (`FOOD`, `TRANSPORT` or `BOOKS`), amount.
- Output: three lines, one per category, for example `Ăn uống: 85000` (food), then `Đi lại` (getting around) and `Sách vở` (books). The printing is already there.
- A category without expenses has a total of 0.

**Constraints**

- 0 to 20 expenses; amounts from 0 to 10,000,000.
