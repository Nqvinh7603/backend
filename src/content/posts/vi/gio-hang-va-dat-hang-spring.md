---
title: "Giỏ hàng và đặt hàng với Spring: mô hình, transaction và chống bán quá kho"
description: "Thiết kế Cart, CartItem, Order, OrderLine; gộp dòng khi thêm cùng sản phẩm; tiền bằng BigDecimal; đặt hàng trong một transaction có requestId chống bấm hai lần, trừ kho nguyên tử, rollback khi hết hàng; trạng thái đơn và lịch sử mua không N+1. Kèm lab Spring Boot 3 chạy bằng test."
date: 2026-11-18
area: spring
level: senior
kind: practice
series: backend-fundamentals
tags: [spring-boot, jpa, transaction, idempotency, e-commerce]
---

> Cụm bài **Spring MVC từ đầu đến cuối**: [1. DispatcherServlet và view](/posts/spring-mvc-dispatcherservlet-va-view) · **2. Giỏ hàng và đặt hàng** · [3. Phân trang và lọc động](/posts/phan-trang-va-loc-dong-jpa-specification)

Giỏ hàng là nơi web bán hàng dễ mất tiền nhất: tổng sai, bán quá số hàng trong kho, bấm "Đặt hàng" hai lần ra hai đơn. Bài này dựng module giỏ hàng và đặt hàng bằng Spring Boot 3 và JPA, đúng khi nhiều người mua cùng lúc.

:::summary
- Bốn bảng: `cart` (1-1 với user), `cart_item` (unique `cart_id, product_id`), `orders`, `order_line`; `order` là từ khoá SQL.
- Thêm cùng sản phẩm hai lần thì **cộng số lượng**; số trên icon giỏ là **giá trị tính ra**, không lưu cột.
- Dòng đơn **chụp lại** tên và giá lúc đặt; giá đổi sau đó không làm đổi đơn cũ.
- Tiền dùng `BigDecimal`, tổng đơn = tổng các dòng, tính một chỗ.
- Đặt hàng = **một transaction**: kiểm `requestId`, trừ kho bằng `UPDATE ... WHERE stock >= :qty`, tạo đơn, xoá giỏ.
- Bẫy số 1: `@Modifying(clearAutomatically = true)` detach giỏ đã nạp, thay đổi mất mà không báo lỗi.

**Hình dung:** giỏ hàng là tờ nháp khách tự sửa; đơn hàng là hoá đơn đã in, giá cố định, chỉ in khi kho còn hàng.
:::

::::sheet
### Giỏ, đơn và ảnh chụp giá
Giỏ hàng giữ **tham chiếu** tới sản phẩm, giá luôn là giá hiện tại. Đơn hàng giữ **bản sao** tên và giá lúc đặt, nên admin đổi giá không làm đổi đơn cũ.

- `cart`: `user_id` unique, mỗi user một giỏ
- `cart_item`: unique `(cart_id, product_id)`, một sản phẩm một dòng
- `orders`: unique `(user_id, request_id)`, chống bấm hai lần
- `order_line`: chụp `product_name`, `unit_price` lúc đặt

### Thêm vào giỏ
Logic "đã có sản phẩm chưa" nằm trong **`Cart.add`**: trùng thì cộng số lượng. Số trên icon giỏ là `totalQuantity()` **tính ra**, không lưu cột.

```java
@Transactional
public int add(Long userId, Long productId,
               int qty) {
  Cart cart = carts.findByUserId(userId)
      .orElseGet(() -> carts.save(newCart(userId)));
  Product p = products.findById(productId)
      .orElseThrow();
  cart.add(p, qty);   // dirty checking, không save
  return cart.totalQuantity();
}
```

### Giỏ trong session hay database
User id lấy từ principal, không lấy từ form. Web thật thường **kết hợp**: khách vãng lai dùng session, đăng nhập thì gộp vào giỏ DB bằng `Cart.add`.

| Nơi giữ | Được | Mất |
| --- | --- | --- |
| Session | Khách chưa đăng nhập dùng được | Mất khi hết hạn, không qua thiết bị |
| Database | Bền, đồng bộ nhiều thiết bị | Mỗi thao tác một lần ghi |

### Đặt hàng trong một transaction
Bốn bước phải thành công cùng nhau trong một **`@Transactional`**. Một bước ném `OutOfStockException` thì Spring **rollback** hết: kho trả lại, giỏ còn nguyên.

```mermaid
flowchart TD
  A["POST /orders + requestId"] --> B{"Đã có đơn với requestId?"}
  B -->|có| C["Trả đơn cũ"]
  B -->|chưa| D["UPDATE stock WHERE stock >= qty"]
  D -->|"0 dòng"| E["Hết hàng: rollback"]
  D -->|"1 dòng"| F["INSERT orders, order_line"]
  F --> G["Xoá giỏ, redirect /orders/thanks"]
```

### Trừ kho chọn cách nào
**UPDATE có điều kiện** để DB vừa kiểm vừa trừ trong một bước. Hai cách khoá khác hợp khi quy tắc không gói được trong `WHERE`.

| Cách | Hợp khi | Giá |
| --- | --- | --- |
| `UPDATE ... WHERE stock >= :qty` | Quy tắc gói trong `WHERE` | Không đọc trước được |
| Optimistic `@Version` | Quy tắc phức tạp, ít tranh chấp | Hàng hot retry liên tục |
| `SELECT ... FOR UPDATE` | Dễ suy luận | Giữ khoá lâu, dễ deadlock |

### Ghi nhớ
- Tiền dùng `BigDecimal`, tổng đơn tính ở một chỗ.
- Đặt tên bảng `orders` vì `ORDER` là từ khoá SQL.
- Unique constraint là lưới an toàn cuối cho check-then-act.
- Trạng thái đơn là máy trạng thái, chặn chuyển sai.
### Điểm phỏng vấn
- Vì sao dòng đơn chụp lại giá? → Giá đổi sau không làm đổi đơn cũ.
- Chống bấm "Đặt hàng" hai lần? → `requestId` ẩn + unique `(user_id, request_id)`.
- Hai người mua món cuối cùng? → `UPDATE ... WHERE stock >= :qty`, 0 dòng là hết.
### Lỗi thường gặp
- `clearAutomatically = true` xoá persistence context, thay đổi trên giỏ mất lặng lẽ.
- Lưu cột tổng số lượng rồi tự cộng trừ, lệch dữ liệu.
- `@EntityGraph` fetch collection kèm `Pageable`: phân trang trong bộ nhớ.
::::

## 1. Mô hình dữ liệu: giỏ, đơn và ảnh chụp giá

**Ý chính:** giỏ chứa **tham chiếu** tới sản phẩm (giá hiện tại); đơn chứa **bản sao** tên và giá lúc đặt.

```mermaid
erDiagram
  USERS ||--o| CART : "có tối đa 1"
  CART ||--|{ CART_ITEM : "gồm"
  PRODUCT ||--o{ CART_ITEM : "được thêm vào"
  USERS ||--o{ ORDERS : "đặt"
  ORDERS ||--|{ ORDER_LINE : "gồm"
  PRODUCT ||--o{ ORDER_LINE : "được mua"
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

| Bảng | Ràng buộc quan trọng | Vì sao |
| --- | --- | --- |
| `cart` | `user_id` unique | mỗi user một giỏ (quan hệ 1-1) |
| `cart_item` | unique `(cart_id, product_id)` | một sản phẩm chỉ một dòng trong giỏ |
| `orders` | unique `(user_id, request_id)` | chống tạo hai đơn từ một lần bấm |
| `order_line` | `product_name`, `unit_price` not null | ảnh chụp lúc đặt, dùng cho hoá đơn và đối soát |

Giỏ chỉ giữ số lượng; giá lấy từ sản phẩm lúc hiển thị và **chốt** lúc đặt hàng. Để cột `price` trong dòng giỏ thì khách thấy một giá, trả một giá khác.

:::pitfall[`order` là từ khoá SQL, entity Order cần tên bảng khác]{level=junior}
Entity `Order` tạo bảng `order`, và `select ... from order` lỗi cú pháp vì `ORDER BY`. Sửa: `@Table(name = "orders")`.
:::

::::deep[Giá trong giỏ, tên class ShopOrder và quan hệ JPA]
- Bản cơ bản để cột `price` trong dòng giỏ hàng; giá đó cũ ngay khi admin đổi giá.
- Lab đặt tên class là `ShopOrder` để khỏi trùng `Sort.Order` của Spring Data. Đừng bật quote mọi identifier chỉ vì một bảng.
- Quan hệ `@OneToOne`, `@OneToMany(mappedBy)` và owning side xem ở bài [quan hệ JPA](/posts/jpa-quan-he-va-persistence-context).
::::

::::deep[Code entity Cart, CartItem, ShopOrder, OrderLine]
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
        OrderLine line = new OrderLine(this, p, qty);   // chụp p.getName(), p.getPrice()
        lines.add(line);
        total = total.add(line.lineTotal());
    }
    public void changeStatus(OrderStatus next) {
        if (!status.canMoveTo(next)) throw new IllegalStateException(status + " -> " + next + " is not allowed");
        status = next;
    }
}
```

`orphanRemoval = true`: bỏ một dòng khỏi list thì Hibernate xoá dòng đó trong DB, nên `cart.remove(id)` và `cart.clear()` không cần repository của `CartItem`. Bản cơ bản phải "xoá cart detail trước rồi mới xoá cart" vì khoá ngoại; ở đây giỏ không bao giờ bị xoá, chỉ rỗng đi.
::::

## 2. Thêm vào giỏ: gộp dòng ngay trong entity

**Ý chính:** "đã có sản phẩm này chưa" nằm trong `Cart.add`, không rải ở controller.

Request chỉ gửi `productId` và `quantity` (mặc định 1). User id lấy từ principal, **không** từ form, nếu không người khác thêm được hàng vào giỏ của mình.

```java
@Transactional
public int add(Long userId, Long productId, int qty) {
    Cart cart = carts.findByUserId(userId).orElseGet(() -> carts.save(new Cart(users.getReferenceById(userId))));
    Product p = products.findById(productId).orElseThrow(() -> new NotFoundException("product " + productId));
    cart.add(p, qty);
    return cart.totalQuantity();
}
```

Không cần `save` ở cuối: `cart` đang managed, Hibernate tự phát hiện thay đổi (dirty checking) và flush khi commit.

| Bẫy | Sửa |
| --- | --- |
| Thêm cùng sản phẩm hai lần ra hai dòng | `Cart.add` cộng vào dòng cũ + unique `(cart_id, product_id)` |
| Lưu cột tổng số lượng rồi tự cộng trừ | Tính `totalQuantity()` từ các dòng mỗi khi cần |
| Xoá dòng theo id gửi lên (IDOR) | Nạp **giỏ của user hiện tại** rồi `cart.remove(itemId)` |

AJAX vẫn phải gửi CSRF token, lần này trong header: Thymeleaf in token ra thẻ meta, JavaScript gắn vào `fetch`.

```javascript
const token = document.querySelector('meta[name="_csrf"]').content;
const header = document.querySelector('meta[name="_csrf_header"]').content;
await fetch('/cart/items', { method: 'POST', headers: { [header]: token },
                             body: new URLSearchParams({ productId: 42, quantity: 1 }) });
```

::::deep[Chi tiết ba bẫy khi thêm và xoá dòng giỏ]
:::pitfall[Thêm cùng sản phẩm hai lần tạo ra hai dòng]{level=junior}
Bản cơ bản mỗi lần bấm "Thêm" là tạo một dòng chi tiết mới, nên giỏ có hai dòng cùng một chiếc laptop. Sửa đúng chỗ là trong aggregate (`Cart.add` cộng số lượng vào dòng cũ), và thêm unique `(cart_id, product_id)` để DB từ chối nếu code nào đó lách qua. Test `addingSameProductTwiceIncrementsQuantity` thêm 1 rồi 2, kiểm còn đúng một dòng với số lượng 3.
:::

:::pitfall[Lưu cột tổng số lượng trong bảng cart rồi tự cộng trừ]{level=mid}
Bản cơ bản giữ cột `sum` trong `cart`, mỗi lần thêm thì `+1`, xoá thì `-1`, rồi chép thêm vào session. Đó là ba bản của cùng một con số. Chỉ cần một nhánh code quên cập nhật (thêm số lượng 2, xoá một dòng có số lượng 3, đặt hàng) là chúng lệch nhau. Tính `totalQuantity()` từ các dòng mỗi khi cần; giỏ vài chục dòng thì chi phí không đáng kể. Nếu thật sự cần cột tổng, cập nhật nó trong cùng transaction và cùng một method với thay đổi dòng.
:::

- Service chạy trong một transaction: tìm giỏ (chưa có thì tạo), nạp sản phẩm, gọi `cart.add`. Số trên icon giỏ là `totalQuantity()`.
- Xoá một dòng: form POST tới `/cart/items/{itemId}/delete` kèm CSRF token. Một `itemId` thuộc giỏ người khác không xoá được gì. Bản cơ bản tìm cart detail theo id gửi lên rồi xoá thẳng, ai đoán được id là xoá được dòng của người khác (IDOR, insecure direct object reference: truy cập đối tượng chỉ bằng id mà không kiểm quyền sở hữu).
- AJAX: thêm vào giỏ không tải lại trang.
::::

## 3. Giỏ trong session hay trong database

**Ý chính:** web thật thường kết hợp: khách vãng lai dùng session hoặc cookie, đăng nhập thì gộp vào giỏ DB.

:::tradeoff[Giỏ hàng trong session hay trong database]{level=mid}
| | Được | Mất |
| --- | --- | --- |
| **Session** | Không cần bảng, khách chưa đăng nhập dùng được | Mất khi hết hạn, không sang thiết bị khác, session to, không thống kê "bỏ giỏ" |
| **Database** | Bền, đồng bộ thiết bị, email nhắc giỏ bỏ dở | Mỗi thao tác một lần ghi, cần dọn giỏ rác |
| **Kết hợp** | Lúc đăng nhập gộp từng dòng bằng `Cart.add` rồi xoá giỏ tạm | Thêm một bước gộp |
:::

Session chỉ giữ **id** hoặc vài con số nhỏ, không giữ entity JPA: entity bị detach, lazy load hỏng, và phải `Serializable` nếu session lưu ra Redis hay JDBC.

::::deep[Giỏ khách vãng lai]
- Session to thì mỗi request phải đọc nó.
- Giỏ khách vãng lai giữ trong session hoặc một bảng có khoá là cookie ẩn danh; gộp thì cộng số lượng nếu trùng.
- Giỏ DB sống qua nhiều thiết bị và lần đăng nhập; giỏ session nhẹ.
::::

## 4. Tiền: BigDecimal và tổng tính từ các dòng

**Ý chính:** giá và tổng dùng `BigDecimal` với cột `DECIMAL`; tổng đơn được cộng ngay trong `ShopOrder.addLine`, nên không có đường nào tạo dòng mà quên cộng tiền.

:::pitfall[Tính tiền bằng double]{level=junior}
`0.1 + 0.2` ra `0.30000000000000004`. Dùng `BigDecimal` tạo từ chuỗi hoặc `valueOf`, so sánh bằng `compareTo` (`equals` coi `2.0` khác `2.00`), cột `DECIMAL(precision, scale)`.
:::

::::deep[Lỗi tổng đơn của bản cơ bản và sai số double]
- Bản cơ bản dùng `double` cho giá, và có lỗi tổng đơn lưu sai: vòng cộng tiền bỏ quên số lượng, sửa thành `sum += price * quantity`. Lỗi đến từ việc tính tổng ở service, tách khỏi nơi tạo dòng.
- Tổng đơn = tổng `unitPrice × quantity` của các dòng.
- `double` lưu số nhị phân. Với tiền đồng chẵn sai số chưa lộ ngay, nhưng sẽ lộ khi có giảm giá phần trăm, thuế hay ngoại tệ. Chi tiết ở bài [BigDecimal và String](/posts/wrapper-bigdecimal-va-string).
::::

## 5. Đặt hàng trong một transaction

**Ý chính:** kiểm trùng, trừ kho, tạo đơn, xoá giỏ phải thành công cùng nhau trong một `@Transactional`; trừ kho bằng `UPDATE` có điều kiện.

```mermaid
sequenceDiagram
    participant U as Trình duyệt
    participant C as CartController
    participant S as OrderService
    participant D as Database
    U->>C: POST /orders (requestId, người nhận)
    C->>S: placeOrder(userId, form)
    S->>D: tìm đơn theo (user_id, request_id)
    alt đã có
        S-->>C: trả đơn cũ
    else chưa có
        S->>D: UPDATE product SET stock = stock - q WHERE id = ? AND stock >= q
        Note over S,D: 0 dòng bị sửa nghĩa là hết hàng, ném lỗi và rollback
        S->>D: INSERT orders, order_line
        S->>D: DELETE cart_item
    end
    C-->>U: 302 /orders/thanks
```

| Quyết định | Cách làm |
| --- | --- |
| **requestId** | UUID sinh khi mở checkout, để trong hidden input; bấm hai lần thì request sau trả lại đơn cũ ([idempotency](/posts/idempotency-trong-he-thong-phan-tan)) |
| **Trừ kho nguyên tử** | `UPDATE ... WHERE stock >= :qty`: DB vừa kiểm vừa trừ, khoá dòng; 0 dòng là hết hàng |
| **Rollback** | Ném `OutOfStockException` (unchecked): kho các dòng trước được trả, không có đơn, giỏ nguyên |

Đặt xong thì redirect sang trang cảm ơn (Post/Redirect/Get, [phần 1](/posts/spring-mvc-dispatcherservlet-va-view)), nên F5 không gửi lại form.

:::tradeoff[Trừ kho: UPDATE có điều kiện, optimistic hay pessimistic lock]{level=senior}
| Cách | Hợp khi | Giá |
| --- | --- | --- |
| **UPDATE có điều kiện** (lab) | Quy tắc gói được trong `WHERE` | Không đọc trước, không retry |
| **Optimistic** (`@Version`) | Quy tắc phức tạp, ít tranh chấp | Hàng hot thì retry liên tục |
| **Pessimistic** (`SELECT ... FOR UPDATE`) | Cần suy luận đơn giản | Giữ khoá lâu, dễ deadlock; khoá theo `product_id` tăng dần |
:::

:::pitfall[clearAutomatically xoá mất thay đổi của entity đã nạp trước đó]{level=senior}
`clearAutomatically` gọi `EntityManager.clear()` sau câu `UPDATE`, nên `Cart` nạp ở đầu method bị **detach**; `cart.clear()` sau đó không sinh `DELETE` nào. Sửa: chỉ giữ `flushAutomatically`.
:::

::::deep[requestId, cách trừ kho và chi tiết bẫy clearAutomatically]
- Unique `(user_id, request_id)` bắt trường hợp hai request chạy song song đúng lúc. Bản cơ bản không trừ kho (chính tác giả nhận đây là thiếu sót).
- Optimistic: đọc, kiểm trong Java, ghi kèm version; xung đột thì retry. Pessimistic: khoá dòng từ lúc đọc; deadlock khi một đơn khoá nhiều sản phẩm theo thứ tự khác nhau.
- Đo trên bài toán đặt vé ở bài [optimistic và pessimistic locking](/posts/optimistic-va-pessimistic-locking); giữ chỗ có hạn (giữ hàng 15 phút khi thanh toán online) ở bài [giữ ghế đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi).
- Lần chạy đầu của lab khai báo `@Modifying(clearAutomatically = true, flushAutomatically = true)`; test báo giỏ vẫn còn 3 món sau khi đặt, không có lỗi nào. `flushAutomatically` flush thay đổi đang chờ trước câu bulk. Đổi lại, `Product` trong context giữ `stock` cũ; ở đây chỉ dùng tên và giá nên không sao. Cần số tồn mới thì gọi `entityManager.refresh(product)`. Bulk update với `@Modifying` ở [JPA phần 2](/posts/orm-va-jpa-phan-2).
::::

::::deep[Code OrderService, câu trừ kho và các test đặt hàng]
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

SQL Hibernate sinh cho câu trừ kho (H2):

```sql
update product p1_0 set stock=(p1_0.stock-cast(? as integer)) where p1_0.id=? and p1_0.stock>=?
```

Các test (Spring Boot 3.5, H2, JDK 21, chạy `mvn test`, đều qua):

| Test | Kiểm điều gì |
| --- | --- |
| `placeOrderSnapshotsPriceDecrementsStockAndIsIdempotent` | 2 MacBook 25 triệu + 1 Dell 12 triệu: tổng 62 triệu, kho Mac 5 → 3, giỏ về 0; gọi lần hai cùng requestId trả cùng id, chỉ 1 đơn |
| `outOfStockRollsBackEverything` | giỏ có 1 Mac và 2 Asus (kho Asus còn 1): ném `OutOfStockException`, kho Mac vẫn 5, giỏ vẫn 3 món, 0 đơn |
| `twoBuyersRaceForLastItem` | hai thread cùng đặt món cuối, xuất phát cùng lúc bằng `CountDownLatch`: đúng một `ok`, một `out`, kho về 0 |
| `checkoutFormValidated` | tên trống, số điện thoại sai: render lại `cart/checkout` với lỗi field |

Tính đúng của test race đến từ DB (khoá dòng khi update), không từ thứ tự thread.
::::

:::til[Unique constraint là lưới an toàn cuối cùng]{level=mid}
"Kiểm rồi mới insert" là check-then-act: hai request song song có thể cùng thấy "chưa có". Unique `(user_id, request_id)` làm request thứ hai lỗi `DataIntegrityViolationException`; bắt ở controller rồi đọc lại đơn đã có.
:::

::::deep[Unique cho dòng giỏ]
Tương tự, unique `(cart_id, product_id)` chặn hai dòng trùng khi hai tab cùng thêm một sản phẩm.
::::

## 6. Trạng thái đơn, trang quản trị và lịch sử mua

**Ý chính:** trạng thái đơn là máy trạng thái nhỏ; trang admin phân trang không fetch dòng, trang lịch sử nạp đơn và dòng trong một câu.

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

`OrderStatus.canMoveTo(next)` dùng `switch` trên enum; `ShopOrder.changeStatus` ném lỗi nếu chuyển không hợp lệ. Huỷ đơn đã trừ kho thì cộng kho lại trong cùng transaction.

Lịch sử mua: `@EntityGraph(attributePaths = "lines")` trên `findByUserIdOrderByIdDesc` sinh **một** câu `left join order_line` thay vì N+1 ([bài N+1](/posts/jpa-persistence-context-va-n-plus-1)).

:::pitfall[Phân trang danh sách đơn kèm fetch collection]{level=senior}
`@EntityGraph` trên query **có `Pageable`** làm Hibernate 6 cảnh báo `HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory`: tải **mọi** đơn vào RAM rồi mới cắt trang. Phân trang trên `orders` không fetch dòng, hoặc lấy trang id trước rồi nạp dòng bằng `where order_id in (...)`.
:::

::::deep[Admin, open-in-view và phân trang]
- Admin chọn trạng thái trong dropdown cũng không đưa được đơn đã giao về "chờ xác nhận". Admin không tạo đơn hộ khách; trang chi tiết chỉ đọc đơn và các dòng.
- N+1: 1 câu lấy đơn + N câu lấy dòng. Với `spring.jpa.open-in-view=false`, thiếu graph thì view đụng `order.lines` ném `LazyInitializationException`; test `historyLoadsLinesOutsideTransaction` kiểm đúng điều đó.
- Fetch collection kèm phân trang: SQL không còn `LIMIT` được (một đơn ra nhiều dòng join). Trang admin chạy với dữ liệu test rồi sập khi có trăm nghìn đơn; bảng admin chỉ cần tổng và trạng thái. Phân trang chi tiết ở [phần 3](/posts/phan-trang-va-loc-dong-jpa-specification).
::::

## Bài tập

**Lab: module giỏ hàng và đặt hàng.** Trên ứng dụng Spring MVC có sẵn user, sản phẩm và đăng nhập (các phần trước), làm:

1. Thêm sản phẩm vào giỏ (số lượng mặc định 1), thêm lại cùng sản phẩm thì cộng số lượng. Hiển thị số món trên icon giỏ, kể cả khi user chưa từng có giỏ (hiện 0).
2. Xoá một dòng khỏi giỏ; sửa số lượng trên trang checkout trước khi xác nhận (số lượng 0 thì xoá dòng).
3. Trang checkout nhập tên, địa chỉ, số điện thoại người nhận; đặt hàng tạo đơn trạng thái `PENDING` với tổng tiền đúng, trừ kho, làm rỗng giỏ, rồi chuyển sang trang cảm ơn.
4. Trang admin: danh sách đơn có phân trang, xem chi tiết, đổi trạng thái theo quy tắc. Trang user: lịch sử mua.

Yêu cầu đúng: bấm "Đặt hàng" hai lần chỉ ra một đơn; hai người cùng mua món cuối thì đúng một người được; hết hàng thì không có gì thay đổi.

::::deep[Lời giải: phần còn lại của lab và những gì senior sẽ làm thêm]
Phần 1 và 3 đã ở mục 2 và mục 5. Sửa số lượng (đoạn này **chưa chạy**, lab chỉ có thêm và xoá):

```java
// Cart
public void changeQuantity(Long itemId, int quantity) {
    if (quantity < 0) throw new IllegalArgumentException("quantity must be >= 0");
    if (quantity == 0) { remove(itemId); return; }
    items.stream().filter(i -> i.getId().equals(itemId)).findFirst()
         .orElseThrow(() -> new NotFoundException("item " + itemId)).setQuantity(quantity);
}
```

Controller nhận danh sách `(itemId, quantity)` từ form checkout, gọi trong một transaction trước khi chuyển sang bước xác nhận. Kiểm `quantity <= stock` ở đây chỉ để báo sớm cho khách; chốt thật vẫn là câu `UPDATE` lúc đặt.

Controller đặt hàng, có bắt trường hợp hai request song song:

```java
@PostMapping("/orders")
String place(@AuthenticationPrincipal ShopUserDetails me, @Valid @ModelAttribute("form") CheckoutForm form,
             BindingResult result, RedirectAttributes ra) {
    if (result.hasErrors()) return "cart/checkout";
    ShopOrder order;
    try { order = orders.placeOrder(me.id(), form); }
    catch (DataIntegrityViolationException dup) {          // request song song đã tạo đơn trước
        order = orderRepo.findByUserIdAndRequestId(me.id(), form.requestId()).orElseThrow();
    }
    ra.addFlashAttribute("orderId", order.getId());
    return "redirect:/orders/thanks";
}
```

(Nhánh `catch` chưa có trong lab và chưa chạy.) Trang admin: `Page<ShopOrder> findByStatus(OrderStatus, Pageable)` không kèm graph.

Một senior sẽ làm thêm:

- **Outbox**: gửi email xác nhận, gọi kho vận qua bảng outbox ghi trong cùng transaction, không gọi API trong `placeOrder` (gọi ngoài rồi rollback thì email đã đi).
- **Thanh toán online**: đơn `PENDING_PAYMENT` giữ hàng có hạn, job trả kho khi hết hạn; IPN và đối soát ở bài [VNPay](/posts/tich-hop-cong-thanh-toan-vnpay).
- **Giá tại thời điểm checkout**: nếu giá đổi giữa lúc xem giỏ và lúc bấm đặt, hiện lại cho khách xác nhận thay vì lặng lẽ tính giá mới.
- **Khoá theo thứ tự** khi dùng `FOR UPDATE` cho nhiều sản phẩm, và giới hạn số lượng mỗi dòng (chặn đặt 10.000 món để giữ kho).
- **Audit trạng thái**: bảng `order_status_history` (ai đổi, lúc nào) thay vì chỉ ghi đè cột `status`.
::::

## Ghi nhớ

- [ ] Dòng đơn chụp tên và giá; dòng giỏ thì không.
- [ ] Đặt hàng: requestId, `UPDATE` có điều kiện, tạo đơn, xoá giỏ trong một transaction.
- [ ] Không lưu cột tổng số lượng, không tính tiền bằng `double`.
- [ ] `clearAutomatically` detach giỏ đã nạp; chỉ dùng `flushAutomatically`.
- [ ] Không phân trang kèm fetch collection.
- [ ] Giỏ khách vãng lai ở session, đăng nhập thì gộp vào giỏ DB.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| checkout | /ˈtʃek.aʊt/ | bước thanh toán, xác nhận đơn | "Checkout validates the receiver details before placing the order." |
| line item | /laɪn ˈaɪ.təm/ | một dòng trong giỏ hoặc đơn | "Each line item snapshots the unit price at order time." |
| snapshot | /ˈsnæp.ʃɑːt/ | bản chụp tại một thời điểm | "We snapshot the product name so old invoices never change." |
| oversell | /ˌoʊ.vɚˈsel/ | bán quá số hàng trong kho | "A conditional update prevents overselling the last item." |
| conditional update | /kənˈdɪʃ.ən.əl ʌpˈdeɪt/ | câu update có điều kiện | "The conditional update returns zero rows when stock is short." |
| idempotency key | /ˌaɪ.dem.pəˈtoʊ.tən.si kiː/ | khoá chống xử lý trùng | "The form carries an idempotency key, so a double click creates one order." |
| derived value | /dɪˈraɪvd ˈvæl.juː/ | giá trị suy ra, không lưu | "The cart count is a derived value, computed from the lines." |
| aggregate | /ˈæɡ.rɪ.ɡət/ | cụm entity giữ quy tắc chung | "Merging duplicate products belongs inside the cart aggregate." |
| roll back | /roʊl bæk/ | huỷ toàn bộ transaction | "If any line is out of stock, the whole order rolls back." |
| state machine | /steɪt məˈʃiːn/ | máy trạng thái | "Order status is a small state machine with allowed transitions." |
