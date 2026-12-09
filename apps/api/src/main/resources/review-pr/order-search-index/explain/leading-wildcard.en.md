# `like '%...%'` cannot use an index

`lower(o.customerEmail) like '%nguyen%'` has a leading wildcard and wraps the column in a function, so no B-tree can help. Even with the right composite index, Postgres must read the merchant's orders in date order and compare strings until 20 rows match. Searching for an email that has 1 order among the merchant's 400,000 reads all 400,000 rows, and every keystroke does it again. With a full email address, merchants usually want an exact match, not "contains".

Fix: split the two kinds of search. A full email is an equality match on a normalized column (`customer_email_lower`) with an index on `(merchant_id, customer_email_lower)`. If "contains" is really needed, use trigrams: `CREATE EXTENSION pg_trgm` and a GIN index `gin (lower(customer_email) gin_trgm_ops)`. The 3-character minimum in this PR does not make the query indexable.
