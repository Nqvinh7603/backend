The class `Box` remembers the two most recent values so you can look back after typing. It can only store notes (`String`). You want to use it for amounts too, without copying it into a second class.

**Task**

(1) Turn `Box` into `Box<T>`. (2) Use a `Box<Integer>` to remember the amounts. (3) Print two more lines about the amounts.

**Input / Output**

- Input: the first line is the number of expenses. Each expense takes two lines: note, amount.
- Output: three lines. Line one shows the last two notes and is already there. Line two shows the last two amounts, for example `Số tiền: 45000 -> 90000` (amount). Line three is the later amount minus the earlier one, for example `Chênh lệch: 45000` (difference).

**Constraints**

- 2 to 20 expenses; amounts from 0 to 100,000,000.
