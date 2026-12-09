**Request changes**: under concurrent requests the stock still oversells: `synchronized` releases the lock before the commit, and the read-then-decrement in Java loses updates.

**Blocking**
- `InventoryService.java:30-35`: read the stock, check it, then `setStock(stock - quantity)`; two transactions both read 1, both write 0, two items sold (lost update).
- `InventoryService.java:28`: `synchronized` ends before the proxy commits and only locks within one JVM; it also queues every reservation behind a single lock.

**Should fix**
- `OutOfStockException.java:3`: a checked exception, so `@Transactional` still commits; a three-line order that runs out on the last line keeps the first two lines decremented.

**What's good**
- `OrderLine` validates a positive quantity in its compact constructor, and `availableStock` is marked `readOnly`.

**Tests to add**
- Concurrency test: stock 1, two threads (released together by a `CountDownLatch`) each reserve 1; exactly one succeeds and stock ends at 0. Also run it without `synchronized` to simulate two instances.
- Three-line order with the last line out of stock: all three products keep their stock.
