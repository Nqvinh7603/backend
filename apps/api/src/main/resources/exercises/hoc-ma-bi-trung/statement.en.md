This month's bank statement has 5 transfer codes, and some were recorded twice. You need to find the first repeat.

**Task**

Write `firstRepeated(codes)`: going from the start of the list, return the first code that is **recorded for the second time**. If no code repeats, return `null`.

**Input / Output**

- Input: the first line is the number of codes, then one code per line.
- Output: the code you found, or `Không có mã trùng` (no repeated code). Reading and printing are already there.
- For `A7, B2, C9, B2, A7` the answer is `B2`: the second `B2` comes before the second `A7`.

**Constraints**

- 0 to 1,000 codes; each has 1 to 20 characters, plain letters and digits; upper and lower case are different.
