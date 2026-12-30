---
title: "Cart and checkout with Spring: the model, the transaction and never overselling"
description: "There is one laptop left and two people both manage to order it, while another customer clicks twice and gets two orders. Building a cart and checkout in Spring so that stock is never oversold, a second click creates no new order, and old invoices don't change when prices do."
date: 2026-11-18
area: spring
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot, jpa, transaction, idempotency, e-commerce]
---

> **Spring MVC end to end** series: [1. DispatcherServlet and views](/en/posts/spring-mvc-dispatcherservlet-va-view) · **2. Cart and checkout** · [3. Pagination and dynamic filters](/en/posts/phan-trang-va-loc-dong-jpa-specification)

:::summary
A cart points at products, so its prices are always current, while an order line copies the name and price at checkout so the invoice never changes later. Placing an order is one transaction: decrement stock with a conditional `UPDATE`, create the order, empty the cart, and if anything fails it all goes back. Each visit to the checkout page carries a `requestId`, and a unique constraint in the database makes sure two clicks still give one order.
:::

::::sheet
### Designing the cart and order tables
A cart line points at the product, so it always shows the current price. An order line copies the name and price at checkout, so later price changes don't touch old orders.

- `cart`: unique `user_id`, one cart per user
- `cart_item`: unique `(cart_id, product_id)`, one row per product
- `orders`: unique `(user_id, request_id)`, blocks duplicate orders
- `order_line`: copies `product_name`, `unit_price` at checkout

### Adding a product to the cart
`Cart.add` checks whether the product is already in the cart and, if so, increases its quantity. `totalQuantity()` computes the number on the cart icon, so no column stores it.

```java
@Transactional
public int add(Long userId, Long productId,
               int qty) {
  Cart cart = carts.findByUserId(userId)
      .orElseGet(() -> carts.save(newCart(userId)));
  Product p = products.findById(productId)
      .orElseThrow();
  cart.add(p, qty);   // dirty checking, no save
  return cart.totalQuantity();
}
```

### Storing the cart in the session or the database
Many sites use both. Guests get a cart in the session, and login merges it into the database cart through `Cart.add`. Take the user id from the principal, never from the form.

| Where | Advantage | Drawback |
| --- | --- | --- |
| Session | Works before login | Lost when the session expires, one device only |
| Database | Not lost, works on every device | One database write per action |

### Placing an order in one transaction
Finding an existing order, decrementing stock, creating the order and clearing the cart share one `@Transactional`. If an item is sold out, `OutOfStockException` makes Spring **roll back** everything.

```mermaid
flowchart TD
  A["POST /orders + requestId"] --> B{"Order with this requestId?"}
  B -->|yes| C["Return the existing order"]
  B -->|no| D["UPDATE stock WHERE stock >= qty"]
  D -->|"0 rows"| E["Out of stock: rollback"]
  D -->|"1 row"| F["INSERT orders, order_line"]
  F --> G["Clear cart, redirect /orders/thanks"]
```

### Decrementing stock: conditional UPDATE, @Version or FOR UPDATE
A **conditional UPDATE** checks and decrements stock in one statement, so try it first. When the rule can't be written in a `WHERE`, use one of the other two.

| Approach | Fits when | Drawback |
| --- | --- | --- |
| `UPDATE ... WHERE stock >= :qty` | Rule fits in `WHERE` | You must check the row count |
| Optimistic `@Version` | Complex rule, few collisions | Popular items need many retries |
| `SELECT ... FOR UPDATE` | Complex rule, many collisions | Later requests wait, deadlock risk |

### Remember
- Keep money in `BigDecimal` with a `DECIMAL` column, never `double`.
- Name the table `orders` because `ORDER` is an SQL keyword.
- A unique constraint blocks duplicate orders from concurrent requests.
- Change order status in one method that only allows valid steps.
### Interview points
- Why copy prices onto order lines? → So later price changes don't alter old orders.
- How do two clicks give one order? → The form sends a `requestId`, and the database has unique `(user_id, request_id)`.
- What if two buyers want the last item? → `UPDATE ... WHERE stock >= :qty` returns 0 rows for the later one.
### Common mistakes
- Setting `clearAutomatically = true` leaves the cart full without any error.
- Storing the total quantity in a column and adjusting it by hand.
- Loading a collection with `@EntityGraph` and `Pageable` makes Hibernate page in memory.
::::

It's flash sale night and one laptop is left. Two people press "Place order" at almost the same moment, and both see the thank-you page. A customer on a weak connection presses the button twice and wakes up to two orders. A few days later the admin changes a product's price, and last month's invoices change too.

## Designing the cart and order tables

**A cart points at products to get the latest price. An order copies the name and price at checkout, so old invoices never change.**

| Rule in the database | Why |
| --- | --- |
| One cart per user, one line per product in a cart | Adding it again increases the quantity on the existing line |
| The order table is called `orders` | `order` is an SQL keyword |
| Money is `BigDecimal` with a `DECIMAL` column | With `double`, `0.1 + 0.2` gives `0.30000000000000004` |

Take the user's id from the login session, never from the form. To remove a line, load the logged-in user's cart and remove it from there. That way nobody can empty someone else's cart by changing a number in the URL.

## Placing an order in one @Transactional

**Decrementing stock, writing the order and emptying the cart sit in one `@Transactional`, so a failure at any step undoes all three.**

```mermaid
flowchart LR
  R["POST /orders + requestId"] --> D{"Order exists?"}
  D -->|"yes"| O["Return the old order"]
  D -->|"no"| U["UPDATE stock WHERE stock >= qty"]
  U -->|"0 rows"| X["Out of stock: rollback"]
  U -->|"1 row"| C["Create order, clear cart, commit"]
```

```java
@Transactional
public ShopOrder placeOrder(Long userId, CheckoutForm form) {
    var existing = orders.findByUserIdAndRequestId(userId, form.requestId());
    if (existing.isPresent()) return existing.get();               // second click: return the old order

    Cart cart = carts.findByUserId(userId).orElseThrow();
    var order = new ShopOrder(userId, form.requestId(), form.receiver());
    for (CartItem item : cart.items()) {
        int changed = products.decreaseStock(item.productId(), item.quantity());
        if (changed == 0) throw new OutOfStockException(item.productId());   // rolls back the whole order
        order.addLine(item.productName(), item.unitPrice(), item.quantity()); // adds to the total now
    }
    cart.clear();                                                  // dirty checking deletes cart_item
    return orders.save(order);
}
// 2 people buy the last item: one gets an order, the other OutOfStockException, stock = 0
```

If the cart has three items and the third is out of stock, the first two return to stock and the cart is untouched. `OutOfStockException` has to be a `RuntimeException`, because by default Spring doesn't roll back on checked exceptions.

## Preventing overselling with a conditional UPDATE

**Check and decrement stock in a single `UPDATE`. If it changes 0 rows, the item is sold out.**

If you read the stock, compare, then write, two requests both read 1 and both write 0. `@Transactional` doesn't prevent that.

```java
@Modifying(flushAutomatically = true)
@Query("update Product p set p.stock = p.stock - :qty where p.id = :id and p.stock >= :qty")
int decreaseStock(Long id, int qty);
```

Whoever comes second waits for the first to commit, and then the database checks the condition again with the new number.

| Approach | Use when |
| --- | --- |
| Conditional `UPDATE` | The default: short, and needs no retries |
| `SELECT ... FOR UPDATE` | The rule doesn't fit in a `WHERE`, such as checking the customer's limit |
| `@Version` column | Same, and two requests rarely change the same product. On a popular item most requests start over |

Whichever you choose, decrement stock in ascending order of product id. Two orders locking the same items in opposite order end in a [deadlock](https://steelreed.com/en/interview/transactions/database-deadlock-prevention/).

## Preventing duplicate orders with requestId and a unique constraint

**Each visit to the checkout page gets one `requestId`. Every click sends the same id, so the server returns the existing order.**

1. The server generates a `requestId` and hides it in the form.
2. Two clicks close together may both see "no order yet". The unique constraint on `(user_id, request_id)` stops the later one.
3. Catch the exception outside the transaction, look the order up by `requestId`, and return it if it's there.
4. Do the same for `OutOfStockException`, because the first click may have bought the last item.
5. After a successful order, redirect to the thank-you page so that F5 doesn't submit the form again.

Keep status changes, from `PENDING` to `DELIVERED`, in one method that knows which steps are allowed. When an order is cancelled, put the stock back in the same transaction. The order history page should page over `orders` first and load the lines afterwards; [part 3](https://steelreed.com/en/posts/phan-trang-va-loc-dong-jpa-specification/) explains why.

## Exercises

### Exercise 1: Test that @Transactional alone still oversells

An AI writes this method to reserve stock and notes "it has `@Transactional`, so we can't oversell". Write a test that proves it wrong, then fix it.

```java
@Transactional
public void reserve(Long productId, int qty) {
    Product p = products.findById(productId).orElseThrow();
    if (p.getStock() < qty) throw new OutOfStockException(productId);
    p.setStock(p.getStock() - qty);
}
```

::::deep[Solution to Exercise 1]
Test against a real PostgreSQL through Testcontainers: stock 1, two threads calling `reserve(id, 1)`, a `CountDownLatch` so they start together, then count the successes. You'll get 2, with stock at 0. The stock column alone looks perfectly normal; only counting the successes reveals the bug.

At READ COMMITTED, PostgreSQL's default, both transactions read 1 and both write 0, and the second write covers the first. This is called a lost update.

Fix it with the conditional `UPDATE` above and check the number of rows returned. `@Version` with retries, or `@Lock(PESSIMISTIC_WRITE)` when reading, would also work. Run the test again: one success, one sold out.
::::

### Exercise 2: Cart not emptied after enabling clearAutomatically

Someone changed `decreaseStock` to `@Modifying(clearAutomatically = true, flushAutomatically = true)`. Since then orders still succeed and are correct, but the cart isn't emptied. There is no exception. What happened?

::::deep[Solution to Exercise 2]
`clearAutomatically` calls `EntityManager.clear()` after the `UPDATE`. Hibernate stops tracking every entity it had loaded, including the `Cart` fetched at the top of the method. The later `cart.clear()` only changes an ordinary object in memory, so Hibernate produces no `DELETE`.

Remove `clearAutomatically` and keep `flushAutomatically`. If you need the product's new stock, use `entityManager.refresh(product)`. Add a check for `cartItems.count() == 0` to the checkout test, because this bug throws no exception.
::::

## Useful phrases for interviews

- "The cart references products; the order snapshots name and price at checkout."
- "Merging duplicate products belongs inside the cart aggregate, backed by a unique constraint."
- "The cart count is a derived value, so I compute it instead of storing it."
- "Placing an order is one transaction: idempotency check, stock decrement, order insert, cart cleanup."
- "A conditional update returns zero rows when stock is short, and that triggers a rollback."
- "The form carries an idempotency key, so a double click still creates one order."
- "clearAutomatically detached my cart, so the later changes were silently dropped."
- "Paginating with a collection fetch makes Hibernate page in memory, so I page over the parent only."
- "Order status is a small state machine with explicit allowed transitions."
