# SQL injection through the status filter

`status` comes straight from the query string and is pasted between quotes. Send `status=PAID' union select id, null, email || ':' || password_hash, null, null from app_user --` and the report returns every user's email and password hash in the `full_name` column. A MANAGER account, or anyone who steals one, can read or change any table the application's DB user can reach. The date range being bound with `?` does not protect the parts that are concatenated.

Fix: bind it like the dates: `sql.append(" and o.status = ?")` and add `status` to the parameter list. Better, take an `OrderStatus` enum as the `@RequestParam` so invalid values are rejected with 400 before any SQL runs.
