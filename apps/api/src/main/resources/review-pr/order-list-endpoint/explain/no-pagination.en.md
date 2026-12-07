# Returns the whole orders table, no pagination

`findAll(Sort)` has no limit: with 2 million rows in `orders`, the endpoint loads 2 million entities into the persistence context, keeps them all on the heap, then serializes one JSON array. One call can fill the heap or hold a connection for tens of seconds, while the admin page shows 20 rows.

A list API always needs pages and an upper bound. Take a `Pageable` (default 20, sorted by `createdAt`), set `spring.data.web.pageable.max-page-size` (Spring allows up to 2,000 by default) and return a `PagedModel` rather than a `PageImpl`. For a big table where users only click "Load more", use keyset pagination (`where created_at < :cursor`) instead of OFFSET.
