# The search has no row limit

`getResultList()` has no `setMaxResults`: a one-letter keyword like "a" matches most of the table, so 500,000 users means 500,000 entities on the heap for one keystroke. `lower(email) like '%a%'` has a leading wildcard and wraps the column in a function, so no B-tree index applies and Postgres scans the whole table each time.

Fix: `setMaxResults(50)` (or a `Pageable`) and a minimum keyword length of 2–3 characters. For "contains" search on a large table, use a trigram index (`pg_trgm`, GIN) or full-text search rather than `like '%…%'`.
