A leaderboard of 1000 accounts by balance, including overdrawn accounts (negative balance).

**Task**

Sort accounts by balance, highest first; equal balances by id ascending (string order).

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: each line is `ID BALANCE`: an account id (unique) and an integer balance.
- Output: one `rank. ID BALANCE` per line, ranks from 1.

**Constraints**

- At most 1000 lines; −2·10^9 ≤ BALANCE ≤ 2·10^9.
