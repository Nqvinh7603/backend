# Rows are locked in cart order, so two carts can deadlock

Each line locks its `Stock` row with `SELECT ... FOR UPDATE` in the order the client sent. Cart A is [phone, case], cart B is [case, phone]: A locks phone, B locks case, then each waits for the row the other holds. PostgreSQL detects the cycle after `deadlock_timeout` (1 s) and aborts one checkout with an error. In a flash sale many carts share the same hot SKUs, and the payment call inside the transaction keeps the locks long, so this happens many times a minute.

Fix: always lock in one global order. Merge the lines by SKU and lock them with one query, `where s.sku in :skus order by s.sku`, using `PESSIMISTIC_WRITE`. Retry any remaining deadlock by rerunning the whole transaction.
