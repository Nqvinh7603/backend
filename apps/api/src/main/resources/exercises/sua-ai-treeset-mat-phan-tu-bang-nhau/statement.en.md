The admin page shows the top K customers by balance. The first stdin line is K (1 ≤ K ≤ 100). Each following line is `ID BALANCE`: an account id (unique) and an integer balance 0 ≤ BALANCE ≤ 10^15. At most 1000 accounts.

Print at most K lines `rank. ID BALANCE`, highest balance first, equal balances by id ascending (string order), ranks from 1. The last line is `accounts N`: the total number of accounts.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
