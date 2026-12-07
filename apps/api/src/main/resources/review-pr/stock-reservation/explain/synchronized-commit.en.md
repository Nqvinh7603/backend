# synchronized releases the lock before the transaction commits

`@Transactional` runs in Spring's proxy: the proxy opens the transaction, calls `reserve`, then commits after the method returns. `synchronized` only holds the bean's monitor while the method runs, so the lock is released before the commit. A second request enters at once, reads the stock (READ COMMITTED does not see uncommitted changes) and still oversells.

Even with the right ordering, `synchronized` only locks inside one JVM: two pods have two separate monitors. It also queues every reservation of every product behind one lock, and each waiting request already holds an open DB connection.

Fix: drop `synchronized` and rely on the database (a conditional update, `@Version`, or row locks). The lock must live until the commit, and every instance must see the same lock.
