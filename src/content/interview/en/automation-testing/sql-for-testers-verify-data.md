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

A success screen doesn't prove the data is right. Testers use SQL to check data after an action and to find bad records.

| Task | Query |
|---|---|
| Check a new order | `WHERE code = 'ORD-981'` |
| Orphan records | `LEFT JOIN ... WHERE parent.id IS NULL` |
| Duplicates | `GROUP BY ... HAVING COUNT(*) > 1` |
| Totals match | `SUM(items)` vs `orders.total` |

**3 points to say:**

1. Check the data as well as the screen.
2. LEFT JOIN + IS NULL finds orphan records.
3. Read-only, on test environments.

## 1. Check an order's status and total with SQL

The site has just said "Order placed". This query returns the order's status, the total that was stored, and the total worked out again from the items:

```sql
SELECT o.status, o.total, SUM(i.price * i.qty) AS items_total
FROM orders o JOIN order_items i ON i.order_id = o.id
WHERE o.code = 'ORD-981'
GROUP BY o.status, o.total;
```

The two totals should match, after allowing for any shipping fee or discount. If no row comes back, the order may have been saved without its items, because `JOIN` only keeps orders that have a matching item.

## 2. Find orphan records with `LEFT JOIN`

When `order_items` has no foreign key, an order can be deleted while its items stay, and those items become orphan records. To find them, start from the child table: `FROM order_items i LEFT JOIN orders o ON o.id = i.order_id WHERE o.id IS NULL`.

`LEFT JOIN` keeps every item. Where the order is missing, the `orders` columns are NULL, and the last condition picks out exactly those rows.

## 3. Find duplicate emails with `GROUP BY` and `HAVING`

Click the sign-up button twice, fast, then run this:

```sql
SELECT email, COUNT(*) FROM users GROUP BY email HAVING COUNT(*) > 1;   -- duplicate emails
```

If any row shows up, say in the bug report that `email` needs a unique constraint.

## Follow-up questions

- **Can you edit the DB to create data?** Only on your own environment, with scripts. Creating it through the API is better, because the data goes through the business rules.
- **Production?** Read-only, on a replica, following access rules.
- **Trap:** Look for missing parents with an INNER JOIN and the orphans never show up, so you report clean data while it is broken.
