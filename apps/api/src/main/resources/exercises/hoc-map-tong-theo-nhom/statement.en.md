You name your own categories: "Ăn uống" (food) today, "Thú cưng" (pets) tomorrow. The program has to total each category without knowing in advance which ones exist.

**Task**

Complete the method `totalByCategory(expenses)`: return a map from category name to the total amount of that category.

**Input / Output**

- Input: the first line is the number of expenses. Each expense takes two lines: category name, amount. A negative amount is a refund.
- Output: one line per category, in the order they first appear. The last line, `Số nhóm`, is the number of categories. Reading and printing are already there.
- The `LinkedHashMap` already in the method keeps that order for you.

**Constraints**

- 0 to 50 expenses; every total fits in an `int`.
