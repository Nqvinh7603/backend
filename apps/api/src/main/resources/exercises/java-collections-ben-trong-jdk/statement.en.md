A wallet service keeps the balances of tens of thousands of accounts in memory and looks them up constantly.

**Task**

Write `AccountIndex`, wrapping a `HashMap<AccountId, Long>` (balances), and process each command. `AccountId` is a `record`, so `equals`/`hashCode` come for free. Remove while iterating with `values().removeIf(...)`: a `for`-each loop that calls `map.remove` throws `ConcurrentModificationException`.

**Input / Output**

- Input: one command per line.
- `add <id> <balance>`: insert or overwrite; prints nothing.
- `find <id>`: print the balance, or `missing`.
- `removeEmpty`: remove every account with balance 0, print `removed <count>`.
- `size`: print the number of accounts.

**Constraints**

- Hidden tests have over 40,000 commands: lookups must be O(1) on average.
