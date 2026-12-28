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
### Cart, order and the price snapshot
A cart holds a **reference** to the product, so its price is always current. An order holds a **copy** of name and price at checkout, so price changes don't touch old orders.

- `cart`: unique `user_id`, one cart per user
- `cart_item`: unique `(cart_id, product_id)`, one row per product
- `orders`: unique `(user_id, request_id)`, stops double submits
- `order_line`: snapshots `product_name`, `unit_price` at checkout

### Adding to the cart
The "is this product already here" logic lives in **`Cart.add`**: a duplicate adds to the quantity. The cart badge count is `totalQuantity()`, **computed**, not stored.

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

### Cart in the session or the database
Take the user id from the principal, never from the form. Real sites usually **combine** both: guests use the session, and login merges into the DB cart via `Cart.add`.

| Where | Gain | Cost |
| --- | --- | --- |
| Session | Works before login | Lost on expiry, not across devices |
| Database | Durable, synced across devices | A DB write per action |

### Checkout in one transaction
Four steps must succeed together inside one **`@Transactional`**. If any step throws `OutOfStockException`, Spring **rolls back** everything: stock returns, the cart stays.

```mermaid
flowchart TD
  A["POST /orders + requestId"] --> B{"Order with this requestId?"}
  B -->|yes| C["Return the existing order"]
  B -->|no| D["UPDATE stock WHERE stock >= qty"]
  D -->|"0 rows"| E["Out of stock: rollback"]
  D -->|"1 row"| F["INSERT orders, order_line"]
  F --> G["Clear cart, redirect /orders/thanks"]
```

### Choosing how to decrement stock
A **conditional UPDATE** lets the DB check and decrement in one step. The two locking styles fit when the rule doesn't fit in a `WHERE`.

| Approach | Fits when | Cost |
| --- | --- | --- |
| `UPDATE ... WHERE stock >= :qty` | Rule fits in `WHERE` | No read-before-write logic |
| Optimistic `@Version` | Complex rule, little contention | Hot items retry constantly |
| `SELECT ... FOR UPDATE` | Easy to reason about | Long locks, deadlock risk |

### Remember
- Money is `BigDecimal`; the order total is computed in one place.
- Name the table `orders` because `ORDER` is an SQL keyword.
- A unique constraint is the last safety net for check-then-act.
- Order status is a state machine that blocks bad moves.
### Interview points
- Why snapshot prices on order lines? → Later price changes don't alter old orders.
- Stop double "Place order" clicks? → Hidden `requestId` + unique `(user_id, request_id)`.
- Two buyers, one item left? → `UPDATE ... WHERE stock >= :qty`, 0 rows means sold out.
### Common mistakes
- `clearAutomatically = true` clears the context; cart changes vanish silently.
- Storing a total-quantity column and adjusting it by hand.
- `@EntityGraph` collection fetch with `Pageable`: paging happens in memory.
::::

It's flash sale night and one laptop is left. Two people press "Place order" at almost the same moment, and both see the thank-you page. The same night a customer on a weak connection presses the button twice and wakes up to two orders. A few days later the admin changes a product's price, and accounting calls to ask why last month's invoices have changed too.

All three can be prevented. The last one is the easiest, so do it first.

## The cart is a draft, the order is a printed invoice

Customers are still editing their cart, so each line only needs to point at a product and hold a quantity. The price comes from the product table each time the cart is opened. An order is final: each line copies the name and price at the moment of checkout. The admin can change the price or delete the product, and old invoices stay as they were.

A few rules belong in the database itself. One cart per user. One line per product in a cart, so adding it again increases the quantity on the existing line. Call the table `orders`, because `order` is an SQL keyword. Keep money in `BigDecimal` with a `DECIMAL` column; with `double`, `0.1 + 0.2` gives `0.30000000000000004`, and after a few thousand orders the books don't match.

Take the user's id from the login session, never from the submitted form. The same goes for removing a line: load the cart of the logged-in user and remove it from there, so nobody can empty someone else's cart by changing a number in the URL.

## Four steps that finish together or not at all

When the customer places the order, the server checks whether this click already has an order, decrements stock, writes the order and empties the cart. If stock goes down and the order then fails to save, you've lost goods, so everything sits in one `@Transactional`.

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

If the cart has three items and the third is out of stock, the exception rolls the transaction back: the first two return to stock, the cart is untouched, and the customer only has to take that item out. `OutOfStockException` has to be a `RuntimeException`, because by default Spring doesn't roll back on checked exceptions.

## The last laptop

The most natural way to write this is to read the stock, compare it, and write the new number. Two requests both read 1, both see enough, and both write 0. `@Transactional` doesn't prevent that.

`decreaseStock` puts the check and the decrement into one statement and returns how many rows it changed:

```java
@Modifying(flushAutomatically = true)
@Query("update Product p set p.stock = p.stock - :qty where p.id = :id and p.stock >= :qty")
int decreaseStock(Long id, int qty);
```

Whoever comes second has to wait for the first to commit, and then the database checks the condition again with the new number. With stock at 0 no row is changed, you get 0 back and report that it's sold out.

I reach for this first because it is short and needs no retries. When the rule doesn't fit in a `WHERE`, for example because you also have to look at the customer's limit, lock the row with `SELECT ... FOR UPDATE`, or use a `@Version` column if collisions are rare. On a hot item, `@Version` makes most requests start over. Whichever you choose, when a cart has several items, decrement stock in ascending order of product id. Two orders locking the same items in opposite order end in a [deadlock](https://steelreed.com/en/interview/transactions/database-deadlock-prevention/).

## Two clicks on a slow connection

When the checkout page opens, the server generates a `requestId` and hides it in the form. However many times the button is pressed the id stays the same, so a later click finds the existing order and returns it.

If two clicks come very close together, both may see "no order yet". The unique constraint on `(user_id, request_id)` stops the later one. Don't show the customer an error just yet. Catch the exception outside the transaction, look the order up by `requestId`, and if it's there, return it. Do the same for `OutOfStockException`: if this was the last item, the second click finds it sold out although the customer has already bought it.

After a successful order, redirect to the thank-you page so that F5 doesn't submit the form again.

From here the order moves through its statuses, from `PENDING` to `DELIVERED`. Keep status changes in one method that knows which steps are allowed, and when an order is cancelled, put the stock back in the same transaction. The order history page should page over `orders` first and load the lines afterwards; [part 3](https://steelreed.com/en/posts/phan-trang-va-loc-dong-jpa-specification/) explains why.

## Exercises

### Exercise 1: "It has @Transactional, so it's safe"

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
Test against a real PostgreSQL through Testcontainers: stock 1, two threads calling `reserve(id, 1)`, a `CountDownLatch` so they start together, then count the successes. You'll get 2, with stock at 0. The stock column alone looks perfectly normal; only counting the orders reveals it.

At READ COMMITTED, PostgreSQL's default, both transactions read 1 and both write 0, and the second write covers the first. This is called a lost update.

Fix it with the conditional `UPDATE` above and check the number of rows returned. `@Version` with retries, or `@Lock(PESSIMISTIC_WRITE)` when reading, would also work. Run the test again: one success, one sold out.
::::

### Exercise 2: Order placed, three items still in the cart

Someone changed `decreaseStock` to `@Modifying(clearAutomatically = true, flushAutomatically = true)`. Since then orders still succeed and are correct, but the cart isn't emptied. There is no exception. What happened?

::::deep[Solution to Exercise 2]
`clearAutomatically` calls `EntityManager.clear()` after the `UPDATE`. Hibernate forgets every entity it had loaded, including the `Cart` fetched at the top of the method. The later `cart.clear()` only changes an ordinary object in memory, and nobody is tracking it to produce a `DELETE`.

Remove `clearAutomatically` and keep `flushAutomatically`. If you need the product's new stock, use `entityManager.refresh(product)`. Add a check for `cartItems.count() == 0` to the checkout test, because this kind of bug never announces itself.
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
