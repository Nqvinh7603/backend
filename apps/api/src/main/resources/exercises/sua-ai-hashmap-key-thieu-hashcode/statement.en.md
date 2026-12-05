The end-of-day report sums 100,000 transactions per account in a `HashMap<AccountId, Long>`.

**Task**

Compute the total amount of each account.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: each line is a transaction `BANK:number amount`, e.g. `VCB:0011 250000`; amount is an integer, possibly negative.
- Output: the number of distinct accounts, then one line per account `BANK:number total`, sorted by the account text ascending.

**Constraints**

- At most 100,000 lines and 1,000 accounts.
