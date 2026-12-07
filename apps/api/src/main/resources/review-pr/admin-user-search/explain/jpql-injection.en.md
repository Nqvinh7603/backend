# User input concatenated into JPQL

`q` and `sort` go straight into the JPQL string, and Hibernate parses the whole string as a query. With `q = x' or 'a'<>'` the query becomes `like '%x' or 'a'<>'%'`: always true, every user comes back (the payload is all lowercase, so `toLowerCase` does not break it). `sort` sits after `order by u.` with no lowercasing and no quote to close: `id * 0 + case when u.passwordHash like '$2a$10$a%' then 0 else 1 end` makes the result order depend on each character of the hash. Repeating that (boolean-based blind) reads columns and entities the API never returns.

`@PreAuthorize` only narrows who can call it; it does not make the query safe. One compromised admin account, an XSS in the admin UI, or a lower-privileged admin who should never see hashes is enough.

Fix: bind parameters (`:pattern`, `setParameter`) for values and a whitelist of column names for `order by` (identifiers cannot be bound). An unknown column throws `IllegalArgumentException`, mapped to 400 in a `@ControllerAdvice`. Also escape `%` and `_` in the keyword if users should be able to search for those characters.
