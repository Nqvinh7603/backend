# The report returns every matching row, with no limit

Nothing caps the result. A manager picks "from 2020-01-01" and the query returns 3 million orders: `JdbcTemplate.query` builds 3 million `SalesRow` objects in one `List`, Jackson then serializes all of them, and a single request takes over a gigabyte of heap and a DB connection for tens of seconds. Two managers doing it at once can push the pod into OutOfMemoryError.

Fix: page the screen view: `limit ? offset ?` with a max page size (say 100), or keyset (`where (o.order_date, o.id) < (?, ?)`) for deep pages; add `o.id` as a tie-breaker to the sort so pages are stable. For a full export, stream rows to a CSV with `setFetchSize` instead of building a `List`.
