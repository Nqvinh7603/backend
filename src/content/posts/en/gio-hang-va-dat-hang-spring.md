---
title: "Cart and checkout with Spring: the model, the transaction and never overselling"
description: "Designing Cart, CartItem, Order and OrderLine; merging lines when the same product is added twice; money as BigDecimal; placing an order in one transaction with a requestId against double clicks, an atomic stock decrement and a rollback when stock runs out; order status and order history without N+1. With a Spring Boot 3 lab verified by tests."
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
```mermaid
flowchart LR
  R["POST /orders + requestId"] --> D{"Order exists?"}
  D -->|"yes"| O["Return the old order"]
  D -->|"no"| U["UPDATE stock WHERE stock >= qty"]
  U -->|"0 rows"| X["Out of stock: rollback"]
  U -->|"1 row"| C["Create order, clear cart, commit"]
```

- The cart holds **references** to products (current price); order lines **snapshot** name and price at checkout.
- Adding the same product twice adds to the quantity; the number on the cart icon is computed, not stored.
- Money uses `BigDecimal`; the order total is added as each line is added, in one place.
- Checkout is **one transaction**: check `requestId`, decrement stock with `UPDATE ... WHERE stock >= :qty`, create the order, clear the cart.
- `@Modifying(clearAutomatically = true)` detaches the loaded cart: changes vanish without any error.

**Read on if:** you're building checkout, or have seen two orders from one click on "Place order".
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

## 1. The problem

A flash sale has **1 laptop** left and 2 people click "Place order": both succeed and stock goes to -1. The same day, a customer double-clicks on a slow network and gets two orders. Later an admin changes the price, and old invoices change too because order lines didn't store the price.

## 2. Key idea

A cart is a draft the customer edits. An order is a printed invoice: fixed prices, printed only if stock exists.

| Table | Key constraint | Why |
| --- | --- | --- |
| `cart` | `user_id` unique | one cart per user |
| `cart_item` | unique `(cart_id, product_id)` | one line per product |
| `orders` | unique `(user_id, request_id)` | no two orders from one click |
| `order_line` | `product_name`, `unit_price` not null | a snapshot for invoices and reconciliation |

Name the table `orders`: `order` is an SQL keyword. Take the user id from the principal, never from the form, or anyone can add items to someone else's cart. To delete a line, load **the current user's cart** and remove from it; never delete by an id the client sent.

### 2.1 How do you decrement stock?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| `UPDATE ... WHERE stock >= :qty` | the rule fits in a `WHERE` | you must read other data before deciding |
| Optimistic (`@Version`) | complex rules, low contention | hot items: endless retries |
| Pessimistic (`SELECT ... FOR UPDATE`) | you want simple reasoning | long-held locks; for many products lock by ascending `product_id` |
| Cart in the session | anonymous visitors | you need a durable cart across devices |

A session cart holds only **ids** and quantities, never JPA entities. On login, merge each line into the DB cart.

## 3. In Java

One `@Transactional`; an unchecked exception rolls everything back.

```java
@Transactional
public ShopOrder placeOrder(Long userId, CheckoutForm form) {
    var existing = orders.findByUserIdAndRequestId(userId, form.requestId());
    if (existing.isPresent()) return existing.get();               // second click: old order

    Cart cart = carts.findByUserId(userId).orElseThrow();
    var order = new ShopOrder(userId, form.requestId(), form.receiver());
    for (CartItem item : cart.items()) {
        int changed = products.decreaseStock(item.productId(), item.quantity());
        if (changed == 0) throw new OutOfStockException(item.productId());   // rolls back the order
        order.addLine(item.productName(), item.unitPrice(), item.quantity()); // adds to the total
    }
    cart.clear();                                                  // dirty checking deletes cart_item
    return orders.save(order);
}
// 2 buyers, last item: one gets the order, the other OutOfStockException, stock = 0
```

`decreaseStock` is `@Modifying(flushAutomatically = true) @Query("update Product p set p.stock = p.stock - :qty where p.id = :id and p.stock >= :qty")`. The unique `(user_id, request_id)` catches two parallel requests that both see "no order yet"; catch `DataIntegrityViolationException` and reload the order. Redirect after checkout (Post/Redirect/Get) so F5 doesn't resubmit.

::::deep[Money, order status and order history]
- With `double`, `0.1 + 0.2` is `0.30000000000000004`. Use `BigDecimal` built from strings or `valueOf`, compare with `compareTo` (`equals` treats `2.0` and `2.00` as different), and `DECIMAL` columns.
- Order status is a small state machine: `PENDING → CONFIRMED → SHIPPING → DELIVERED`, cancellable from `PENDING` or `CONFIRMED`. `changeStatus` throws on invalid moves; cancelling an order that took stock adds it back in the same transaction.
- Order history: `@EntityGraph(attributePaths = "lines")` gives one `left join` instead of N+1.
- Don't put a collection-fetching `@EntityGraph` on a query with `Pageable`: Hibernate 6 warns `HHH90003004` and paginates **in memory** after loading every order. Paginate `orders` without lines, or fetch a page of ids first and load lines with `where order_id in (...)`.
::::

## 4. Working with AI

**Hand to AI:** entities and repositories, Thymeleaf pages, Testcontainers integration tests with two parallel buyers.

**Check in AI-written code:**

- [ ] Stock is decremented with a conditional `UPDATE` or a lock, not `findById` then `setStock`.
- [ ] There is a `requestId` and a unique `(user_id, request_id)`.
- [ ] Order lines store name and price; cart lines don't store price.
- [ ] No `double` for money; the total is computed in one place.
- [ ] No `clearAutomatically = true` in a method that still uses loaded entities.

## 5. Exercises

### Exercise 1: Review a "safe" stock reservation

The AI wrote this, saying "it's `@Transactional`, so we can't oversell". Find the bug, name a test that proves it, fix it.

```java
@Transactional
public void reserve(Long productId, int qty) {
    Product p = products.findById(productId).orElseThrow();
    if (p.getStock() < qty) throw new OutOfStockException(productId);
    p.setStock(p.getStock() - qty);
}
```

::::deep[Solution to Exercise 1]
Check-then-act: two transactions both read `stock = 1`, both see enough, both write `0`. Under READ COMMITTED (PostgreSQL's default) this is a **lost update**: stock reaches 0 but there are two orders.

Test: Testcontainers PostgreSQL, stock 1, two threads call `reserve(id, 1)` via a `CountDownLatch`, count successes: 2.

Fix: `UPDATE product SET stock = stock - :qty WHERE id = :id AND stock >= :qty` and check the row count; or `@Version` with retries; or `@Lock(PESSIMISTIC_WRITE)` on the read.
::::

### Exercise 2: Read a "cart not empty" incident

After changing `decreaseStock` to `@Modifying(clearAutomatically = true, flushAutomatically = true)`, a test reports: checkout succeeds, the order is right, but the cart still holds 3 items. No exception. Diagnose and fix.

::::deep[Solution to Exercise 2]
`clearAutomatically` calls `EntityManager.clear()` after the `UPDATE`, so the `Cart` loaded at the start of the method is **detached**. `cart.clear()` then only changes an in-memory object; dirty checking no longer tracks it, so no `DELETE` is issued.

Fix: keep only `flushAutomatically`. If you need the product's new stock, call `entityManager.refresh(product)`. Add a test asserting `cartItems.count() == 0` after checkout.
::::

## Summary

- Order lines snapshot name and price; cart lines don't.
- Checkout: `requestId`, conditional `UPDATE`, create order, clear cart, all in one transaction.
- A unique constraint is the last safety net for check-then-act.
- Money uses `BigDecimal`, totals computed in one place.
- `clearAutomatically` detaches loaded entities; use only `flushAutomatically`.

Read more: [Part 3: Pagination and dynamic filters](/en/posts/phan-trang-va-loc-dong-jpa-specification).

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
