The admin page shows the top K of up to 1000 customers by balance.

**Task**

Print the top K, highest balance first, equal balances by id ascending (string order), and count every account.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: the first line is K; each next line is `ID BALANCE`: an account id (unique) and an integer balance.
- Output: at most K lines `rank. ID BALANCE`, ranks from 1; the last line is `accounts N`: the total number of accounts.

**Constraints**

- 1 ≤ K ≤ 100; at most 1000 accounts; 0 ≤ BALANCE ≤ 10^15.
