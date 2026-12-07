# User input concatenated into JPQL

`q` and `sort` go straight into the JPQL string, and Hibernate parses the whole string as a query. With `q = x' or '1'='1`, the quote closes the string literal and the `where` clause is always true: every user comes back. `sort` is even easier, sitting after `order by u.` with no lowercasing and no quote to close: `id, case when u.passwordHash like '$2a$10$a%' then 0 else 1 end` reorders the results by each character of the hash, enough for boolean-based blind extraction.

`@PreAuthorize` only narrows who can call it; it does not make the query safe. A leaked support-admin account or one CSRF request is enough.

Fix: bind parameters (`:pattern`, `setParameter`) for values and a whitelist of column names for `order by` (identifiers cannot be bound). Also escape `%` and `_` in the keyword if users should be able to search for those characters.
