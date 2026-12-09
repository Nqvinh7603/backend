# SQL injection through the sort and direction parameters

`sort` and `direction` are appended to `order by` as raw text. `sort=(case when (select substr(password_hash,1,1) from app_user where id=1)='$' then o.total else o.id end)` lets an attacker read any value one character at a time from the row order (blind injection), and some drivers also accept stacked statements such as `; delete from orders`. A bind parameter does not help here: `order by ?` sorts by a constant, because placeholders can only stand for values, not column names or keywords.

Fix: map the request value through a whitelist, for example `Map.of("date", "o.order_date", "customer", "c.full_name", "total", "o.total")`, reject anything else with 400, and accept only `asc` or `desc` for the direction (an enum works).
