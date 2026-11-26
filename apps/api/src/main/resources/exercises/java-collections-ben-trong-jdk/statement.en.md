Write `AccountIndex`, wrapping a `HashMap<AccountId, Long>` (balances), and process the commands on stdin, one per line:

- `add <id> <balance>`: insert or overwrite; prints nothing;
- `find <id>`: print the balance, or `missing`;
- `removeEmpty`: remove every account with balance 0, print `removed <count>`;
- `size`: print the number of accounts.

`AccountId` is a `record`, so `equals`/`hashCode` come for free. Remove while iterating with `values().removeIf(...)`: a `for`-each loop that calls `map.remove` throws `ConcurrentModificationException`.

Hidden tests have over 40,000 commands: lookups must be O(1) on average.
