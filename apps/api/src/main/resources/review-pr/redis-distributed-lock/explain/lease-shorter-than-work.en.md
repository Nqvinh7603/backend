# The lock lease is shorter than the work it protects

`LOCK_LEASE` is 10 seconds, but the guarded block calls the bank with a 30-second `BANK_TIMEOUT`. Pod A is busy with merchant 40 while pod B locks merchant 42 at second 0. The bank is slow and B's transfer takes 15 seconds, so the key expires at second 10. At second 12 A reaches merchant 42, gets the lock, reads the same balance (B has not called `recordPayout` yet) and pays it again. Nothing renews the lease.

Fix: make the lease longer than the worst case (bank timeout plus ledger write, for example 90 seconds) or renew it while working, as Redisson's watchdog does. A lease alone is never fully safe, so also make the payout safe to repeat: a payout reference the bank deduplicates, or a fencing token checked on the ledger write.
