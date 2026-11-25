---
title: "Cart and checkout with Spring: the model, the transaction and never overselling"
description: "Designing Cart, CartItem, Order and OrderLine; merging lines when the same product is added twice; money as BigDecimal; placing an order in one transaction with a requestId against double clicks, an atomic stock decrement and a rollback when stock runs out; order status and order history without N+1. With a Spring Boot 3 lab verified by tests."
date: 2026-11-18
area: spring
level: senior
kind: practice
series: backend-fundamentals
tags: [spring-boot, jpa, transaction, idempotency, e-commerce]
---

> **Spring MVC end to end** series: [1. DispatcherServlet and views](/en/posts/spring-mvc-dispatcherservlet-va-view) · **2. Cart and checkout** · [3. Pagination and dynamic filters](/en/posts/phan-trang-va-loc-dong-jpa-specification)

The cart is where an online shop most easily loses money: wrong totals, selling more than is in stock, a double click on "Place order" creating two orders. This post builds the cart and checkout module with Spring Boot 3 and JPA, correct when many people buy at once.

:::summary
- Four tables: `cart` (1-1 with the user), `cart_item` (unique `cart_id, product_id`), `orders`, `order_line`; `order` is an SQL keyword.
- Adding the same product twice **adds to the quantity**; the cart icon's number is a **derived value**, not a column.
- Order lines **snapshot** the name and price at order time; later price changes don't touch old orders.
- Money uses `BigDecimal`; the order total = the sum of the lines, computed in one place.
- Placing an order = **one transaction**: check `requestId`, decrement stock with `UPDATE ... WHERE stock >= :qty`, create the order, clear the cart.
- Trap #1: `@Modifying(clearAutomatically = true)` detaches the loaded cart, and changes vanish without an error.

**Picture it:** the cart is a scratch pad the customer edits freely; the order is a printed invoice with fixed prices, printed only when stock really exists.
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

## 1. The data model: cart, order and price snapshots

**Key idea:** the cart holds **references** to products (current price); the order holds **copies** of the name and price at order time.

```mermaid
erDiagram
  USERS ||--o| CART : "has at most 1"
  CART ||--|{ CART_ITEM : "contains"
  PRODUCT ||--o{ CART_ITEM : "added as"
  USERS ||--o{ ORDERS : "places"
  ORDERS ||--|{ ORDER_LINE : "contains"
  PRODUCT ||--o{ ORDER_LINE : "bought as"
  CART_ITEM {
    bigint cart_id
    bigint product_id
    int quantity
  }
  ORDER_LINE {
    bigint order_id
    string product_name
    decimal unit_price
    int quantity
  }
  ORDERS {
    bigint user_id
    string request_id
    decimal total
    string status
  }
```

| Table | Key constraint | Why |
| --- | --- | --- |
| `cart` | `user_id` unique | one cart per user (1-1) |
| `cart_item` | unique `(cart_id, product_id)` | one line per product in a cart |
| `orders` | unique `(user_id, request_id)` | one click can't create two orders |
| `order_line` | `product_name`, `unit_price` not null | the snapshot at order time, for invoices and reconciliation |

The cart keeps only quantities; the price comes from the product when displayed and is **locked in** at checkout. With a `price` column on cart lines, customers see one price and pay another.

:::pitfall[`order` is an SQL keyword, so the Order entity needs another table name]{level=junior}
An `Order` entity creates an `order` table, and `select ... from order` is a syntax error because of `ORDER BY`. Fix: `@Table(name = "orders")`.
:::

::::deep[Prices in the cart, the ShopOrder class name and JPA relationships]
- The basic version keeps a `price` column on cart lines; it goes stale as soon as an admin changes the price.
- The lab names the class `ShopOrder` to avoid clashing with Spring Data's `Sort.Order`. Don't turn on quoting for every identifier because of one table.
- `@OneToOne`, `@OneToMany(mappedBy)` and the owning side are covered in [JPA relationships](/en/posts/jpa-quan-he-va-persistence-context).
::::

::::deep[Code: Cart, CartItem, ShopOrder, OrderLine entities]
```java
@Entity
public class Cart {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @OneToOne(optional = false) @JoinColumn(name = "user_id", unique = true) private AppUser user;
    @OneToMany(mappedBy = "cart", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<CartItem> items = new ArrayList<>();

    public void add(Product product, int quantity) {
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        for (CartItem item : items)
            if (item.getProduct().getId().equals(product.getId())) { item.increase(quantity); return; }
        items.add(new CartItem(this, product, quantity));
    }
    public void remove(Long itemId) { items.removeIf(i -> i.getId().equals(itemId)); }
    public void clear() { items.clear(); }
    public int totalQuantity() { return items.stream().mapToInt(CartItem::getQuantity).sum(); }
}

@Entity
@Table(uniqueConstraints = @UniqueConstraint(columnNames = {"cart_id", "product_id"}))
public class CartItem { /* id, @ManyToOne cart (LAZY), @ManyToOne product, int quantity */ }

@Entity
@Table(name = "orders", uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "request_id"}))
public class ShopOrder {
    // id, user (LAZY), requestId, total, status = PENDING, receiver*, createdAt
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL) private List<OrderLine> lines = new ArrayList<>();
    public void addLine(Product p, int qty) {
        OrderLine line = new OrderLine(this, p, qty);   // snapshots p.getName(), p.getPrice()
        lines.add(line);
        total = total.add(line.lineTotal());
    }
    public void changeStatus(OrderStatus next) {
        if (!status.canMoveTo(next)) throw new IllegalStateException(status + " -> " + next + " is not allowed");
        status = next;
    }
}
```

`orphanRemoval = true`: removing a line from the list makes Hibernate delete that row, so `cart.remove(id)` and `cart.clear()` need no `CartItem` repository. The beginner version has to "delete the cart details first, then the cart" because of the foreign key; here the cart is never deleted, it just becomes empty.
::::

## 2. Adding to the cart: merge lines inside the entity

**Key idea:** "is this product already in the cart?" lives in `Cart.add`, not scattered across controllers.

The request sends only `productId` and `quantity` (default 1). The user id comes from the principal, **not** the form, or someone else could add items to your cart.

```java
@Transactional
public int add(Long userId, Long productId, int qty) {
    Cart cart = carts.findByUserId(userId).orElseGet(() -> carts.save(new Cart(users.getReferenceById(userId))));
    Product p = products.findById(productId).orElseThrow(() -> new NotFoundException("product " + productId));
    cart.add(p, qty);
    return cart.totalQuantity();
}
```

No `save` at the end: `cart` is managed, so Hibernate detects the change (dirty checking) and flushes on commit.

| Trap | Fix |
| --- | --- |
| Adding the same product twice gives two lines | `Cart.add` adds to the existing line + unique `(cart_id, product_id)` |
| Storing a total-quantity column and updating it by hand | Compute `totalQuantity()` from the lines whenever needed |
| Deleting a line by the submitted id (IDOR) | Load **the current user's cart**, then `cart.remove(itemId)` |

AJAX still needs the CSRF token, this time in a header: Thymeleaf prints it into meta tags and JavaScript attaches it to `fetch`.

```javascript
const token = document.querySelector('meta[name="_csrf"]').content;
const header = document.querySelector('meta[name="_csrf_header"]').content;
await fetch('/cart/items', { method: 'POST', headers: { [header]: token },
                             body: new URLSearchParams({ productId: 42, quantity: 1 }) });
```

::::deep[The three add/remove traps in detail]
:::pitfall[Adding the same product twice creates two lines]{level=junior}
In the beginner version every click on "Add" creates a new detail row, so the cart ends up with two lines for the same laptop. The right fix lives in the aggregate (`Cart.add` adds to the existing line), plus a unique `(cart_id, product_id)` so the database rejects any code path that sneaks around it. The test `addingSameProductTwiceIncrementsQuantity` adds 1, then 2, and checks there is exactly one line with quantity 3.
:::

:::pitfall[Storing a total-quantity column on the cart and updating it by hand]{level=mid}
The beginner version keeps a `sum` column on `cart`, does `+1` on add and `-1` on delete, and also copies it into the session. That's three copies of one number. One code path that forgets to update it (adding quantity 2, deleting a line with quantity 3, placing an order) and they drift apart. Compute `totalQuantity()` from the lines when needed; for a few dozen lines the cost is negligible. If you really need a cached total, update it in the same transaction and the same method as the line change.
:::

- The service runs in one transaction: find the cart (create it if missing), load the product, call `cart.add`. The cart icon's number is `totalQuantity()`.
- Removing a line: a form POSTs to `/cart/items/{itemId}/delete` with the CSRF token. An `itemId` from someone else's cart deletes nothing. The basic version looks up the cart detail by the submitted id and deletes it directly, so anyone who guesses an id can delete another user's line (IDOR, insecure direct object reference: accessing an object by id without checking ownership).
- AJAX: adding to the cart without reloading the page.
::::

## 3. Cart in the session or in the database

**Key idea:** real shops usually combine them: guests use the session or a cookie, and logging in merges into the database cart.

:::tradeoff[Shopping cart in the session or in the database]{level=mid}
| | Gains | Costs |
| --- | --- | --- |
| **Session** | No table, guests can use it | Lost on expiry, not on other devices, bloats the session, no "abandoned cart" stats |
| **Database** | Durable, synced across devices, abandoned-cart emails | A DB write per action, needs cleanup of junk carts |
| **Combined** | On login, merge each line with `Cart.add`, then drop the temporary cart | One extra merge step |
:::

The session should hold only an **id** or a few small numbers, never JPA entities: they get detached, lazy loading breaks, and they must be `Serializable` if the session lives in Redis or JDBC.

::::deep[Guest carts]
- A big session has to be read on every request.
- A guest cart lives in the session or in a table keyed by an anonymous cookie; merging adds quantities for duplicates.
- A database cart survives devices and logins; a session cart is lightweight.
::::

## 4. Money: BigDecimal and a total computed from the lines

**Key idea:** prices and totals use `BigDecimal` with `DECIMAL` columns; the total is added inside `ShopOrder.addLine`, so no code path can create a line and forget the money.

:::pitfall[Calculating money with double]{level=junior}
`0.1 + 0.2` gives `0.30000000000000004`. Use `BigDecimal` built from a string or `valueOf`, compare with `compareTo` (`equals` treats `2.0` and `2.00` as different), columns `DECIMAL(precision, scale)`.
:::

::::deep[The basic version's total bug and double rounding]
- The basic version uses `double` for prices and had a wrong-total bug: the summing loop forgot the quantity, fixed as `sum += price * quantity`. The bug came from computing the total in the service, away from where lines are created.
- Order total = the sum of `unitPrice × quantity` over the lines.
- `double` stores binary fractions. With whole-dong amounts the error doesn't show at first, but it will with percentage discounts, tax or foreign currency. Details in [BigDecimal and String](/en/posts/wrapper-bigdecimal-va-string).
::::

## 5. Placing the order in one transaction

**Key idea:** the duplicate check, stock decrement, order creation and cart clearing succeed together in one `@Transactional`; stock goes down through a conditional `UPDATE`.

```mermaid
sequenceDiagram
    participant U as Browser
    participant C as CartController
    participant S as OrderService
    participant D as Database
    U->>C: POST /orders (requestId, receiver)
    C->>S: placeOrder(userId, form)
    S->>D: find order by (user_id, request_id)
    alt already exists
        S-->>C: return the existing order
    else new
        S->>D: UPDATE product SET stock = stock - q WHERE id = ? AND stock >= q
        Note over S,D: 0 rows updated means out of stock, throw and roll back
        S->>D: INSERT orders, order_line
        S->>D: DELETE cart_item
    end
    C-->>U: 302 /orders/thanks
```

| Decision | How |
| --- | --- |
| **requestId** | A UUID generated when checkout opens, in a hidden input; on a double click the second request returns the existing order ([idempotency](/en/posts/idempotency-trong-he-thong-phan-tan)) |
| **Atomic stock decrement** | `UPDATE ... WHERE stock >= :qty`: the DB checks and decrements in one step, locking the row; 0 rows means out of stock |
| **Rollback** | Throwing `OutOfStockException` (unchecked): earlier lines' stock is restored, no order, the cart stays |

After placing the order, redirect to a thank-you page (Post/Redirect/Get, [part 1](/en/posts/spring-mvc-dispatcherservlet-va-view)), so F5 doesn't resubmit.

:::tradeoff[Decrementing stock: conditional UPDATE, optimistic or pessimistic lock]{level=senior}
| Approach | Fits when | Cost |
| --- | --- | --- |
| **Conditional UPDATE** (the lab) | The rule fits in the `WHERE` | No prior read, no retries |
| **Optimistic** (`@Version`) | Complex rules, low contention | Hot items retry constantly |
| **Pessimistic** (`SELECT ... FOR UPDATE`) | You want simple reasoning | Holds locks longer, deadlock-prone; lock by ascending `product_id` |
:::

:::pitfall[clearAutomatically wipes out changes to entities loaded earlier]{level=senior}
`clearAutomatically` calls `EntityManager.clear()` after the `UPDATE`, so the `Cart` loaded at the start of the method is **detached**; the later `cart.clear()` produces no `DELETE`. Fix: keep only `flushAutomatically`.
:::

::::deep[requestId, stock strategies and the clearAutomatically trap in detail]
- The unique `(user_id, request_id)` catches two requests racing at the same moment. The basic version doesn't decrement stock at all (its author admits this is a gap).
- Optimistic: read, check in Java, write with the version; retry on conflict. Pessimistic: lock the row from the read onwards; deadlocks happen when one order locks several products in different orders.
- Measured on a ticketing problem in [optimistic and pessimistic locking](/en/posts/optimistic-va-pessimistic-locking); time-limited holds (holding stock 15 minutes during online payment) in [holding seats concurrently](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi).
- The lab's first run declared `@Modifying(clearAutomatically = true, flushAutomatically = true)`; the test reported the cart still had 3 items after checkout, with no error. `flushAutomatically` flushes pending changes before the bulk statement. The trade-off: the `Product` in the context keeps its old `stock`; here only name and price are used, so that's fine. If you need the new stock, call `entityManager.refresh(product)`. Bulk updates with `@Modifying` are in [JPA part 2](/en/posts/orm-va-jpa-phan-2).
::::

::::deep[Code: OrderService, the stock query and the order tests]
```java
public interface ProductRepository extends JpaRepository<Product, Long>, JpaSpecificationExecutor<Product> {
    @Modifying(flushAutomatically = true)
    @Query("update Product p set p.stock = p.stock - :qty where p.id = :id and p.stock >= :qty")
    int decreaseStock(@Param("id") Long id, @Param("qty") int qty);
}

@Service
public class OrderService {
    @Transactional
    public ShopOrder placeOrder(Long userId, CheckoutForm form) {
        var existing = orders.findByUserIdAndRequestId(userId, form.requestId());
        if (existing.isPresent()) return existing.get();

        Cart cart = carts.findByUserId(userId).orElseThrow(() -> new NotFoundException("cart"));
        if (cart.getItems().isEmpty()) throw new IllegalStateException("cart is empty");

        ShopOrder order = new ShopOrder(users.getReferenceById(userId), form.requestId(),
                form.receiverName(), form.receiverAddress(), form.receiverPhone());
        for (CartItem item : cart.getItems()) {
            if (products.decreaseStock(item.getProduct().getId(), item.getQuantity()) == 0)
                throw new OutOfStockException(item.getProduct().getName());
            order.addLine(item.getProduct(), item.getQuantity());
        }
        cart.clear();
        return orders.save(order);
    }
}
```

The SQL Hibernate generates for the stock query (H2):

```sql
update product p1_0 set stock=(p1_0.stock-cast(? as integer)) where p1_0.id=? and p1_0.stock>=?
```

The tests (Spring Boot 3.5, H2, JDK 21, run with `mvn test`, all green):

| Test | What it checks |
| --- | --- |
| `placeOrderSnapshotsPriceDecrementsStockAndIsIdempotent` | 2 MacBooks at 25M + 1 Dell at 12M: total 62M, Mac stock 5 → 3, cart back to 0; a second call with the same requestId returns the same id, only 1 order |
| `outOfStockRollsBackEverything` | cart with 1 Mac and 2 Asus (Asus stock 1): throws `OutOfStockException`, Mac stock still 5, cart still 3 items, 0 orders |
| `twoBuyersRaceForLastItem` | two threads order the last item, released together by a `CountDownLatch`: exactly one `ok`, one `out`, stock 0 |
| `checkoutFormValidated` | blank name, bad phone: re-renders `cart/checkout` with field errors |

The race test is correct because of the database (the row lock taken by the update), not because of thread ordering.
::::

:::til[A unique constraint is the last safety net]{level=mid}
"Check, then insert" is check-then-act: two parallel requests can both see "not there yet". The unique `(user_id, request_id)` makes the second fail with `DataIntegrityViolationException`; catch it in the controller and reread the existing order.
:::

::::deep[Uniqueness for cart lines]
Likewise, the unique `(cart_id, product_id)` blocks duplicate lines when two tabs add the same product.
::::

## 6. Order status, the admin page and order history

**Key idea:** order status is a small state machine; the admin page paginates without fetching lines, and the history page loads orders and lines in one query.

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED
    PENDING --> CANCELLED
    CONFIRMED --> SHIPPING
    CONFIRMED --> CANCELLED
    SHIPPING --> DELIVERED
    DELIVERED --> [*]
    CANCELLED --> [*]
```

`OrderStatus.canMoveTo(next)` uses a `switch` on the enum; `ShopOrder.changeStatus` throws on an invalid transition. Cancelling an order whose stock was decremented must add the stock back in the same transaction.

Order history: `@EntityGraph(attributePaths = "lines")` on `findByUserIdOrderByIdDesc` produces **one** `left join order_line` query instead of N+1 ([the N+1 post](/en/posts/jpa-persistence-context-va-n-plus-1)).

:::pitfall[Paginating orders while fetching a collection]{level=senior}
An `@EntityGraph` on a query **with a `Pageable`** makes Hibernate 6 warn `HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory`: it loads **every** matching order into RAM, then slices the page. Paginate `orders` without fetching lines, or fetch a page of ids first and load lines with `where order_id in (...)`.
:::

::::deep[Admin, open-in-view and pagination]
- Picking a status in the admin dropdown still can't move a delivered order back to "pending". Admins don't create orders on a customer's behalf; the detail page only reads the order and its lines.
- N+1: 1 query for orders + N queries for lines. With `spring.jpa.open-in-view=false`, without the graph a view touching `order.lines` throws `LazyInitializationException`; the `historyLoadsLinesOutsideTransaction` test checks exactly that.
- Collection fetch with pagination: the SQL can't use `LIMIT` any more (one order joins to many rows). The admin page works on test data and falls over at a hundred thousand orders; the admin table only needs the total and status. Pagination in depth is in [part 3](/en/posts/phan-trang-va-loc-dong-jpa-specification).
::::

## Exercises

**Lab: the cart and checkout module.** On a Spring MVC app that already has users, products and login (earlier parts), build:

1. Add a product to the cart (default quantity 1); adding the same product again increases the quantity. Show the item count on the cart icon, including for users who never had a cart (show 0).
2. Remove a line from the cart; change quantities on the checkout page before confirming (quantity 0 removes the line).
3. A checkout page for the receiver's name, address and phone; placing the order creates a `PENDING` order with the right total, decrements stock, empties the cart and redirects to a thank-you page.
4. Admin: a paginated order list, a detail view, status changes that follow the rules. User: purchase history.

Correctness requirements: clicking "Place order" twice yields one order; when two people buy the last item exactly one succeeds; when stock runs out nothing changes.

::::deep[Solution: the rest of the lab and what a senior would add]
Parts 1 and 3 are in sections 2 and 5. Changing quantities (this snippet was **not run**; the lab has only add and remove):

```java
// Cart
public void changeQuantity(Long itemId, int quantity) {
    if (quantity < 0) throw new IllegalArgumentException("quantity must be >= 0");
    if (quantity == 0) { remove(itemId); return; }
    items.stream().filter(i -> i.getId().equals(itemId)).findFirst()
         .orElseThrow(() -> new NotFoundException("item " + itemId)).setQuantity(quantity);
}
```

The controller receives a list of `(itemId, quantity)` from the checkout form and applies it in one transaction before the confirmation step. Checking `quantity <= stock` here only warns the customer early; the real guarantee is still the `UPDATE` at order time.

The order controller, handling two parallel requests:

```java
@PostMapping("/orders")
String place(@AuthenticationPrincipal ShopUserDetails me, @Valid @ModelAttribute("form") CheckoutForm form,
             BindingResult result, RedirectAttributes ra) {
    if (result.hasErrors()) return "cart/checkout";
    ShopOrder order;
    try { order = orders.placeOrder(me.id(), form); }
    catch (DataIntegrityViolationException dup) {          // a parallel request created the order first
        order = orderRepo.findByUserIdAndRequestId(me.id(), form.requestId()).orElseThrow();
    }
    ra.addFlashAttribute("orderId", order.getId());
    return "redirect:/orders/thanks";
}
```

(The `catch` branch isn't in the lab and wasn't run.) Admin page: `Page<ShopOrder> findByStatus(OrderStatus, Pageable)` without a graph.

A senior would also add:

- **Outbox**: send the confirmation email and call logistics through an outbox table written in the same transaction, not API calls inside `placeOrder` (call out, then roll back, and the email is already gone).
- **Online payment**: a `PENDING_PAYMENT` order holds stock for a limited time, and a job releases it on expiry; IPN and reconciliation in the [VNPay post](/en/posts/tich-hop-cong-thanh-toan-vnpay).
- **Price at checkout time**: if the price changes between viewing the cart and clicking order, show it again for confirmation instead of silently charging the new price.
- **Lock ordering** when using `FOR UPDATE` across products, and a per-line quantity cap (stop someone ordering 10,000 units to hoard stock).
- **Status audit**: an `order_status_history` table (who changed what, when) rather than just overwriting `status`.
::::

## Remember

- [ ] Order lines snapshot name and price; cart lines don't.
- [ ] Checkout: requestId, conditional `UPDATE`, create the order, clear the cart in one transaction.
- [ ] No stored total-quantity column, no money in `double`.
- [ ] `clearAutomatically` detaches the loaded cart; use only `flushAutomatically`.
- [ ] Don't paginate while fetching a collection.
- [ ] Guest carts in the session, merged into the DB cart on login.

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
