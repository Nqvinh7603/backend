# Read the stock, then decrement: a lost update under concurrency

Checking `getStock() < quantity` and then calling `setStock(stock - quantity)` is check-then-act on data read earlier. Under READ COMMITTED (PostgreSQL's default), two transactions both read `stock = 1` and both pass the check. Hibernate flushes `update product set name = ?, stock = 0 where id = ?`: the 0 is an absolute value computed in Java. The second update waits for the row lock, then writes that same 0. Result: two items sold, stock 0, no error anywhere.

Fix: let the database check and decrement in one atomic statement: `update Product p set p.stock = p.stock - :qty where p.id = :id and p.stock >= :qty`; zero rows updated means out of stock. Alternatives: a `@Version` column (optimistic, retry on conflict) or `PESSIMISTIC_WRITE` (`select … for update`, locking products in id order to avoid deadlocks).
