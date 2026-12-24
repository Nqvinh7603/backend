---
title: "What do testers use SQL for? How do you write queries to verify data after an action and find orphan records?"
level: mid
access: pro
order: 240
subtopic: test-design
tags: [sql, data-verification, join, manual-testing]
related: [black-white-grey-box-testing, writing-good-bug-report, rest-assured-api-vs-ui-tests]
quiz:
  question: "You need order_items that no longer have a parent order (order deleted, items left). Which query is correct?"
  options:
    - "SELECT * FROM order_items i JOIN orders o ON o.id = i.order_id"
    - "SELECT * FROM order_items i LEFT JOIN orders o ON o.id = i.order_id WHERE o.id IS NULL"
    - "SELECT * FROM orders WHERE id IS NULL"
    - "SELECT COUNT(*) FROM order_items"
  answer: 1
  why: "LEFT JOIN keeps every item; the order columns are NULL when no parent is found. Filtering o.id IS NULL returns exactly the orphan items. INNER JOIN keeps only matched rows, so it never sees them."
  wrong:
    - "A plain `JOIN` keeps only items with a matching order, so orphaned items are dropped from the result."
    - "`id` is the primary key and never NULL, so this is always empty. It does not look at `order_items` either."
    - "This only counts all items; it does not tell which ones lost their parent order."
---

## Short answer

A success screen doesn't guarantee correct data. SQL lets you **verify data after an action** and **find bad data** such as orphan records and duplicates.

| Task | Query |
|---|---|
| Check a new order | `WHERE code = 'ORD-981'` |
| Orphan records | `LEFT JOIN ... WHERE parent.id IS NULL` |
| Duplicates | `GROUP BY ... HAVING COUNT(*) > 1` |
| Totals match | `SUM(items)` vs `orders.total` |

**3 points to say:**

1. Check the data, not just the screen.
2. LEFT JOIN + IS NULL finds orphan records.
3. Read-only, on test environments.

## 1. Checking after placing an order

Like counting the real cash in the drawer, not just reading the register screen.

```sql
SELECT o.status, o.total, SUM(i.price * i.qty) AS items_total
FROM orders o JOIN order_items i ON i.order_id = o.id
WHERE o.code = 'ORD-981'
GROUP BY o.status, o.total;
```

## 2. Finding bad data

```sql
SELECT email, COUNT(*) FROM users GROUP BY email HAVING COUNT(*) > 1;   -- duplicate emails
```

Orphan items: `LEFT JOIN orders`, then filter `o.id IS NULL`.

## Follow-up questions

- **Can you edit the DB to create data?** Only on your own environment, with scripts; creating it via the API is better.
- **Production?** Read-only, on a replica, following access rules.
- **Trap:** using INNER JOIN to find records missing a parent. INNER JOIN drops exactly the rows you're looking for.
