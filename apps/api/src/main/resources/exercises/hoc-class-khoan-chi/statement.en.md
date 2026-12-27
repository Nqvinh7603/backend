The expense tracker has a class `Expense` with three fields: `note`, `price` (for one unit) and `quantity`. Each expense should be able to say how much it cost.

**Task**

Write the method `describe()` in the class `Expense`. Reading the data and printing are already done.

**Input / Output**

- Input: the first line is the number of expenses. Each expense takes three lines: note, unit price, quantity.
- Output: one line per expense, `Cà phê x2 = 70000`, where 70000 is the unit price times the quantity.
- When the quantity is 1, leave out the `x1` part: `Sách Java = 120000`.

**Constraints**

- 1 to 10 expenses; unit price from 0 to 10,000,000; quantity from 1 to 100.
