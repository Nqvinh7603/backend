In the evening you copy 10 expenses from paper into the computer. A single mistyped `30k` stops the whole program, and the lines after it are never added.

**Task**

There are two places to write code. (1) `readAmount` throws `IllegalArgumentException` when the amount is not above 0. (2) `main` catches the exception of each line, prints a message and reads on.

**Input / Output**

- Input: the first line is how many lines to read. Then one amount per line, possibly mistyped or empty.
- Output: one result per line, as in the table. The last line is `Tổng: ` (total) and the sum of the valid amounts.

| Line | Print |
| --- | --- |
| Valid | `Đã ghi 45000` (saved) |
| Not a whole number | `Không phải số: 30k` (not a number) |
| A number, but not above 0 | `Phải lớn hơn 0: -5` (must be above 0) |

**Constraints**

- 1 to 20 lines; the amounts and the total fit in an `int`.
