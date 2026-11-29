Each stdin line is a transaction `BANK:number amount`, for example `VCB:0011 250000` (amount is an integer, possibly negative). The program sums the amounts per account in a `HashMap<AccountId, Long>`.

Print the number of distinct accounts, then one line per account `BANK:number total`, sorted by the account text ascending.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

Limits: at most 100,000 lines and 1,000 accounts.
