# N+1 queries while mapping each order to the DTO

`findAll` runs one SELECT for N orders. `customer` is `@ManyToOne(fetch = LAZY)`, so each order holds a proxy; calling `getFullName()` makes Hibernate fire another SELECT on `customer`. `getItems().size()` initializes the lazy collection: one more SELECT on `order_item` per order.

That is up to 1 + 2N statements (a customer already loaded comes from the persistence context): 500 orders means close to 1,000 database round trips. Twenty local orders hide it; production does not. Switching to `EAGER` does not help: `findAll` runs a query (Criteria), not a `find` by id, so Hibernate loads the eager association with a separate SELECT for each distinct customer.

Fix: fetch exactly the columns you need in one statement with a DTO projection (`join` the customer, `size(o.items)` becomes a counting subquery), or `join fetch` / `@EntityGraph` when you really need entities. Turn on `hibernate.generate_statistics` or count queries in a test to catch this again.
