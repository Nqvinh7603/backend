The system receives statement files from over 20 banks, each with its own delimiter character.

**Task**

Sum the amounts per account, using exactly the delimiter from the first line.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: the first line is the delimiter; each next line is `account<delimiter>amount`, an integer amount (possibly negative).
- Output: one `account total` line per account, in alphabetical order of account.

**Constraints**

- The delimiter is exactly one character, not a letter, digit or space.
- At most 1000 lines; |amount| ≤ 10^12.
