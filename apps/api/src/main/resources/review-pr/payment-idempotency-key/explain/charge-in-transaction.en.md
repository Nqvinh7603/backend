# A DB transaction stays open during the card charge

Before this PR `pay` had no transaction and borrowed a connection only to save. Now `@Transactional` holds a pooled connection from the first query through the HTTP call to the provider: usually 1–3 seconds, 30 when the provider is slow. With a 10-connection pool and the provider at 20 seconds, 10 paying customers exhaust the pool and every other endpoint times out. "Commit together" does not hold either: if the commit fails after the charge, the money is taken, both rows roll back, and the retry charges again.

Fix: never call an external system inside a DB transaction. Use three steps: a short transaction that claims the key, the provider call outside any transaction, and a second short transaction that saves the payment and marks the record `COMPLETED`.
