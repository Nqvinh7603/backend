# EAGER on the items collection slows down every order query

`fetch = FetchType.EAGER` is part of the mapping, so it applies to every load of `Order`, not just this endpoint. `listForCustomer` only needs id, status, total and date, yet `findByCustomerIdOrderByCreatedAtDesc` is a query, and Hibernate loads the eager collection with one extra SELECT per order: a customer with 200 orders now costs 201 queries instead of 1. Every other screen that touches orders pays the same price, and a query cannot turn EAGER back to lazy.

Fix: keep `items` LAZY (the default for `@OneToMany`) and load them only where needed: `@EntityGraph(attributePaths = "items")` on a `findWithItemsById` method, or `join fetch` in JPQL. With the DTO built inside the `@Transactional` service method, there is no `LazyInitializationException` to avoid.
