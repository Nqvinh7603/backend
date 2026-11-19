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

> Cụm bài **Spring MVC từ đầu đến cuối**: [1. Maven và cấu trúc dự án](/posts/maven-va-cau-truc-du-an-spring-boot) · [2. DispatcherServlet và view](/posts/spring-mvc-dispatcherservlet-va-view) · [3. Form và validation](/posts/form-binding-va-validation-spring-mvc) · [4. Form login với Spring Security](/posts/spring-security-form-login) · [5. Session và remember-me](/posts/spring-session-va-remember-me) · [6. Upload file](/posts/upload-file-spring-mvc) · **7. Giỏ hàng và đặt hàng** · [8. Phân trang và lọc động](/posts/phan-trang-va-loc-dong-jpa-specification)

Giỏ hàng trông đơn giản, nhưng là nơi một web bán hàng dễ mất tiền nhất: tổng sai, bán quá số hàng trong kho, khách bấm "Đặt hàng" hai lần ra hai đơn. Bài này dựng module giỏ hàng và đặt hàng bằng Spring Boot 3 và JPA, sửa các lỗi hay gặp trong bản làm theo hướng dẫn cơ bản. Đọc xong, bạn thiết kế được mô hình dữ liệu và viết được hàm đặt hàng đúng khi nhiều người mua cùng lúc.

:::summary
- Bốn bảng: `cart` (1-1 với user), `cart_item` (unique `cart_id, product_id`), `orders`, `order_line`. `order` là từ khoá SQL, nên đặt tên bảng `orders`.
- Thêm cùng sản phẩm hai lần thì **cộng số lượng** vào dòng cũ, không thêm dòng mới. Số trên icon giỏ hàng là **giá trị tính ra**, không lưu thành cột.
- Dòng đơn hàng **chụp lại** tên và giá lúc đặt. Giá sản phẩm đổi sau đó không làm đổi đơn cũ.
- Tiền dùng `BigDecimal`, tổng đơn = tổng các dòng, tính một chỗ.
- Đặt hàng = **một transaction**: kiểm `requestId` (chống bấm hai lần), trừ kho bằng `UPDATE ... WHERE stock >= :qty`, tạo đơn, xoá giỏ. Một bước lỗi thì rollback hết.
- Bẫy số 1: `@Modifying(clearAutomatically = true)` xoá persistence context giữa chừng, thay đổi trên giỏ đã nạp bị mất mà không báo lỗi.

**Hình dung:** giỏ hàng là tờ nháp khách tự sửa thoải mái; đơn hàng là hoá đơn đã in, có giá cố định, và chỉ được in khi kho thật sự còn hàng.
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

**Ý chính:** giỏ hàng chứa **tham chiếu** tới sản phẩm (giá luôn là giá hiện tại); đơn hàng chứa **bản sao** tên và giá tại lúc đặt. Hai thứ trông giống nhau nhưng khác vai trò.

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

Bản cơ bản để cột `price` trong dòng giỏ hàng. Giá đó cũ ngay khi admin đổi giá, và khách thấy một giá, trả một giá khác. Giỏ chỉ nên giữ số lượng; giá lấy từ sản phẩm lúc hiển thị và **chốt** lúc đặt hàng. Quan hệ `@OneToOne`, `@OneToMany(mappedBy)` và owning side xem ở bài [quan hệ JPA](/posts/jpa-quan-he-va-persistence-context).

:::pitfall[`order` là từ khoá SQL, entity Order cần tên bảng khác]{level=junior}
Entity tên `Order` thì Hibernate tạo bảng `order`, và câu `select ... from order` báo lỗi cú pháp vì `ORDER` là từ khoá (`ORDER BY`). Cách sửa: `@Table(name = "orders")`. Lab đặt tên class là `ShopOrder` để khỏi trùng `Sort.Order` của Spring Data. Đừng bật quote mọi identifier chỉ vì một bảng.
:::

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

**Ý chính:** logic "đã có sản phẩm này chưa" nằm trong `Cart.add`, không rải ở controller. Số hiển thị trên icon giỏ là `totalQuantity()` tính từ các dòng.

Request thêm vào giỏ chỉ gửi `productId` và `quantity` (mặc định 1). User id lấy từ principal đã đăng nhập, **không** lấy từ form: tin `userId` do client gửi là để người khác thêm hàng vào giỏ của mình. Service chạy trong một transaction: tìm giỏ (chưa có thì tạo), nạp sản phẩm, gọi `cart.add`.

```java
@Transactional
public int add(Long userId, Long productId, int qty) {
    Cart cart = carts.findByUserId(userId).orElseGet(() -> carts.save(new Cart(users.getReferenceById(userId))));
    Product p = products.findById(productId).orElseThrow(() -> new NotFoundException("product " + productId));
    cart.add(p, qty);
    return cart.totalQuantity();
}
```

Không cần gọi `save` ở cuối: `cart` là entity đang được quản lý (managed), Hibernate tự phát hiện thay đổi (dirty checking) và flush khi commit.

:::pitfall[Thêm cùng sản phẩm hai lần tạo ra hai dòng]{level=junior}
Bản cơ bản mỗi lần bấm "Thêm" là tạo một dòng chi tiết mới, nên giỏ có hai dòng cùng một chiếc laptop. Sửa đúng chỗ là trong aggregate (`Cart.add` cộng số lượng vào dòng cũ), và thêm unique `(cart_id, product_id)` để DB từ chối nếu code nào đó lách qua. Test `addingSameProductTwiceIncrementsQuantity` thêm 1 rồi 2, kiểm còn đúng một dòng với số lượng 3.
:::

:::pitfall[Lưu cột tổng số lượng trong bảng cart rồi tự cộng trừ]{level=mid}
Bản cơ bản giữ cột `sum` trong `cart`, mỗi lần thêm thì `+1`, xoá thì `-1`, rồi chép thêm vào session. Đó là ba bản của cùng một con số. Chỉ cần một nhánh code quên cập nhật (thêm số lượng 2, xoá một dòng có số lượng 3, đặt hàng) là chúng lệch nhau. Tính `totalQuantity()` từ các dòng mỗi khi cần; giỏ vài chục dòng thì chi phí không đáng kể. Nếu thật sự cần cột tổng, cập nhật nó trong cùng transaction và cùng một method với thay đổi dòng.
:::

Xoá một dòng: form POST tới `/cart/items/{itemId}/delete` kèm CSRF token. Service nạp **giỏ của user hiện tại** rồi `cart.remove(itemId)`, nên một `itemId` thuộc giỏ người khác không xoá được gì. Bản cơ bản tìm cart detail theo id gửi lên rồi xoá thẳng, ai đoán được id là xoá được dòng của người khác (lỗi IDOR, insecure direct object reference: truy cập đối tượng chỉ bằng id mà không kiểm quyền sở hữu).

Thêm vào giỏ bằng AJAX (không tải lại trang) vẫn phải gửi CSRF token, lần này trong header. Thymeleaf in token ra thẻ meta, JavaScript đọc và gắn vào `fetch`; chi tiết CSRF xem [phần 4](/posts/spring-security-form-login).

```javascript
const token = document.querySelector('meta[name="_csrf"]').content;
const header = document.querySelector('meta[name="_csrf_header"]').content;
await fetch('/cart/items', { method: 'POST', headers: { [header]: token },
                             body: new URLSearchParams({ productId: 42, quantity: 1 }) });
```

## 3. Giỏ trong session hay trong database

**Ý chính:** giỏ trong DB sống qua nhiều thiết bị và lần đăng nhập; giỏ trong session nhẹ và cho khách chưa đăng nhập dùng. Web thật thường kết hợp: khách vãng lai dùng session hoặc cookie, đăng nhập thì gộp vào giỏ DB.

:::tradeoff[Giỏ hàng trong session hay trong database]{level=mid}
- **Session**: không cần bảng, khách chưa đăng nhập vẫn dùng được. Nhưng mất khi session hết hạn, không thấy trên điện thoại khác, làm session to (mỗi request phải đọc nó, xem [phần 5](/posts/spring-session-va-remember-me)), và không thống kê được "bỏ giỏ".
- **Database**: bền, đồng bộ giữa thiết bị, làm được email nhắc giỏ bỏ dở. Nhưng mỗi thao tác là một lần ghi DB, và cần dọn giỏ rác.
- **Kết hợp**: giỏ khách vãng lai giữ trong session hoặc một bảng có khoá là cookie ẩn danh. Lúc đăng nhập, gộp từng dòng vào giỏ DB bằng chính `Cart.add` (cộng số lượng nếu trùng), rồi xoá giỏ tạm.
:::

Dù chọn cách nào, session chỉ nên giữ **id** hoặc vài con số nhỏ, không giữ entity JPA. Entity trong session bị detach, lazy load hỏng, và phải `Serializable` nếu session lưu ra Redis hay JDBC.

## 4. Tiền: BigDecimal và tổng tính từ các dòng

**Ý chính:** giá và tổng dùng `BigDecimal` với cột `DECIMAL`; tổng đơn = tổng `unitPrice × quantity` của các dòng, tính ở một method duy nhất (`ShopOrder.addLine`).

Bản cơ bản dùng `double` cho giá, và có lỗi tổng đơn lưu sai: vòng cộng tiền bỏ quên số lượng, sửa lại thành `sum += price * quantity`. Lỗi đó đến từ việc tính tổng ở service, tách khỏi nơi tạo dòng. Khi tổng được cộng ngay trong `addLine`, không có đường nào tạo dòng mà quên cộng tiền.

:::pitfall[Tính tiền bằng double]{level=junior}
`double` lưu số nhị phân, nên `0.1 + 0.2` ra `0.30000000000000004`. Với tiền đồng chẵn, sai số chưa lộ ngay, nhưng sẽ lộ khi có giảm giá phần trăm, thuế hay tiền ngoại tệ. Dùng `BigDecimal` tạo từ chuỗi hoặc `valueOf`, so sánh bằng `compareTo` (không dùng `equals`, vì `equals` coi `2.0` khác `2.00`), cột `DECIMAL(precision, scale)`. Chi tiết ở bài [BigDecimal và String](/posts/wrapper-bigdecimal-va-string).
:::

## 5. Đặt hàng trong một transaction

**Ý chính:** đặt hàng gồm bốn bước phải thành công cùng nhau: kiểm trùng, trừ kho, tạo đơn, xoá giỏ. Đặt cả bốn trong một `@Transactional`, trừ kho bằng một câu `UPDATE` có điều kiện để hai người không cùng mua được món cuối cùng.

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

Ba quyết định trong luồng này:

- **requestId**: sinh UUID khi mở trang checkout, đặt trong hidden input. Bấm "Đặt hàng" hai lần thì cả hai request mang cùng requestId; request thứ hai tìm thấy đơn cũ và trả lại nó. Unique `(user_id, request_id)` bắt trường hợp hai request chạy song song đúng lúc. Lý thuyết đầy đủ ở bài [idempotency](/posts/idempotency-trong-he-thong-phan-tan).
- **Trừ kho nguyên tử**: `UPDATE ... WHERE stock >= :qty` để DB vừa kiểm vừa trừ trong một bước, khoá dòng trong lúc làm. Trả về 0 dòng nghĩa là không đủ hàng. Bản cơ bản không trừ kho (chính tác giả nhận đây là thiếu sót).
- **Rollback**: ném `OutOfStockException` (unchecked) thì Spring rollback cả transaction: kho của các dòng trước được trả lại, đơn không được tạo, giỏ còn nguyên.

Sau khi đặt xong, controller redirect sang trang cảm ơn (mẫu Post/Redirect/Get, xem [phần 2](/posts/spring-mvc-dispatcherservlet-va-view)), nên F5 không gửi lại form.

:::tradeoff[Trừ kho: UPDATE có điều kiện, optimistic hay pessimistic lock]{level=senior}
- **UPDATE có điều kiện** (lab dùng): một câu SQL, không đọc trước, không retry. Hợp khi quy tắc gói được trong `WHERE` (còn đủ hàng).
- **Optimistic** (`@Version`): đọc, kiểm trong Java, ghi kèm version; xung đột thì retry. Hợp khi quy tắc phức tạp, ít tranh chấp. Hàng hot thì retry liên tục.
- **Pessimistic** (`SELECT ... FOR UPDATE`): khoá dòng từ lúc đọc. Đơn giản để suy luận nhưng giữ khoá lâu hơn, dễ deadlock khi một đơn khoá nhiều sản phẩm theo thứ tự khác nhau (nên khoá theo `product_id` tăng dần).
- Đo trên bài toán đặt vé ở bài [optimistic và pessimistic locking](/posts/optimistic-va-pessimistic-locking); giữ chỗ có hạn (giữ hàng 15 phút khi thanh toán online) ở bài [giữ ghế đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi).
:::

:::pitfall[clearAutomatically xoá mất thay đổi của entity đã nạp trước đó]{level=senior}
Lần chạy đầu của lab, câu trừ kho được khai báo `@Modifying(clearAutomatically = true, flushAutomatically = true)`. Test đặt hàng báo giỏ vẫn còn 3 món sau khi đặt. Nguyên nhân: `clearAutomatically` gọi `EntityManager.clear()` sau câu `UPDATE`, mọi entity đang quản lý bị **detach**, kể cả `Cart` nạp ở đầu method. `cart.clear()` phía sau sửa một object không còn được theo dõi, nên không có câu `DELETE` nào chạy và không có lỗi nào báo.

Sửa: bỏ `clearAutomatically`, chỉ giữ `flushAutomatically` (flush thay đổi đang chờ trước câu bulk). Đổi lại, entity `Product` trong context còn giữ `stock` cũ; ở đây chỉ dùng tên và giá nên không sao. Nếu cần số tồn mới, gọi `entityManager.refresh(product)`. Bulk update với `@Modifying` xem thêm ở [JPA phần 2](/posts/orm-va-jpa-phan-2).
:::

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
Kiểm "đã có đơn với requestId này chưa" rồi mới insert là check-then-act: hai request song song có thể cùng thấy "chưa có". Unique `(user_id, request_id)` làm request thứ hai lỗi `DataIntegrityViolationException` khi insert thay vì tạo đơn trùng. Bắt lỗi đó ở controller rồi đọc lại đơn đã có là đủ. Tương tự, unique `(cart_id, product_id)` chặn hai dòng trùng khi hai tab cùng thêm một sản phẩm.
:::

## 6. Trạng thái đơn, trang quản trị và lịch sử mua

**Ý chính:** trạng thái đơn là một máy trạng thái nhỏ: mỗi trạng thái chỉ được sang vài trạng thái kế tiếp. Trang admin phân trang trên `orders` không fetch kèm dòng; trang lịch sử của một user nạp đơn và dòng trong một câu.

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

`OrderStatus.canMoveTo(next)` dùng `switch` trên enum; `ShopOrder.changeStatus` ném lỗi nếu chuyển không hợp lệ. Admin chọn trạng thái trong dropdown cũng không đưa được đơn đã giao về "chờ xác nhận". Huỷ đơn đã trừ kho thì nhớ cộng kho lại trong cùng transaction. Admin không tạo đơn hộ khách; trang chi tiết chỉ đọc đơn và các dòng.

Lịch sử mua của user: `@EntityGraph(attributePaths = "lines")` trên `findByUserIdOrderByIdDesc` cho Hibernate sinh **một** câu `left join order_line`, thay vì 1 câu lấy đơn + N câu lấy dòng (N+1, xem [bài N+1](/posts/jpa-persistence-context-va-n-plus-1)). Với `spring.jpa.open-in-view=false`, thiếu graph này thì view đụng `order.lines` sẽ ném `LazyInitializationException`; test `historyLoadsLinesOutsideTransaction` kiểm đúng điều đó.

:::pitfall[Phân trang danh sách đơn kèm fetch collection]{level=senior}
Thêm `@EntityGraph(attributePaths = "lines")` vào một query **có `Pageable`** thì SQL không còn `LIMIT` được nữa (một đơn ra nhiều dòng join). Hibernate 6 cảnh báo `HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory`: nó tải **mọi** đơn khớp điều kiện vào RAM rồi cắt trang. Trang admin vẫn chạy với dữ liệu test, rồi sập khi có trăm nghìn đơn. Cách làm: phân trang trên `orders` không fetch dòng (bảng admin chỉ cần tổng và trạng thái), hoặc lấy trang id trước rồi nạp dòng bằng `where order_id in (...)`. Phân trang chi tiết ở [phần 8](/posts/phan-trang-va-loc-dong-jpa-specification).
:::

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

- Giải thích được vì sao dòng đơn hàng chụp lại tên và giá, còn dòng giỏ thì không.
- Viết được hàm đặt hàng: kiểm requestId, trừ kho bằng `UPDATE` có điều kiện, tạo đơn, xoá giỏ trong một transaction.
- Biết vì sao không lưu cột tổng số lượng và không tính tiền bằng `double`.
- Kể được hai bẫy JPA trong module này: `clearAutomatically` làm detach giỏ, và phân trang kèm fetch collection.
- Biết khi nào giữ giỏ trong session, khi nào trong DB, và cách gộp giỏ khi đăng nhập.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao order line phải lưu lại giá và tên sản phẩm thay vì chỉ lưu product_id?]{level=junior}
**Vì đơn hàng là chứng từ tại một thời điểm: giá hay tên sản phẩm đổi sau đó không được làm đổi đơn đã đặt.**

Chỉ lưu `product_id` thì admin tăng giá hôm sau là tổng các đơn cũ "tự" tăng, hoá đơn và đối soát sai. Vẫn giữ `product_id` để thống kê, nhưng tên và đơn giá là bản sao.
:::

:::interview[Đặt tên entity là Order thì gặp lỗi gì?]{level=junior}
**Bảng `order` trùng từ khoá SQL `ORDER`, nên câu `select ... from order` lỗi cú pháp.**

Sửa bằng `@Table(name = "orders")`. Không nên bật quote toàn cục chỉ vì một bảng.
:::

### Mid

:::interview[Khách bấm nút "Đặt hàng" hai lần. Làm sao để chỉ tạo một đơn?]{level=mid}
**Cho form một idempotency key (requestId sinh lúc mở trang checkout), kiểm nó trong transaction đặt hàng, và đặt unique constraint `(user_id, request_id)` làm lưới an toàn.**

Disable nút bằng JavaScript chỉ giảm khả năng, không chặn được (mạng chậm, retry, hai tab). Request thứ hai thấy đơn cũ thì trả lại đơn đó. Nếu hai request chạy song song, request thua sẽ lỗi unique; bắt lỗi rồi đọc lại đơn.
:::

:::interview[Vì sao không nên lưu số lượng món trong giỏ thành một cột riêng?]{level=mid}
**Vì đó là dữ liệu suy ra từ các dòng; lưu riêng thì phải giữ đồng bộ ở mọi nhánh code, và sớm muộn sẽ lệch.**

Tính khi cần là đủ nhanh với vài chục dòng. Nếu thật sự cần cột cache, cập nhật nó trong cùng transaction với thay đổi dòng, ở một method duy nhất của aggregate.
:::

:::interview[Bạn để giỏ hàng trong HttpSession hay trong database?]{level=mid}
**Đã đăng nhập thì database (bền, dùng được trên nhiều thiết bị); khách vãng lai thì session hoặc cookie ẩn danh, gộp vào giỏ DB khi đăng nhập.**

Session nên giữ id, không giữ entity JPA: entity bị detach, lazy load hỏng, phải serializable khi dùng Spring Session lưu ra Redis hay JDBC.
:::

### Senior

:::interview[Hai người cùng mua món hàng cuối cùng. Thiết kế của bạn đảm bảo không bán quá kho thế nào?]{level=senior}
**Trừ kho bằng một câu `UPDATE product SET stock = stock - :q WHERE id = :id AND stock >= :q` trong transaction đặt hàng; 0 dòng bị sửa thì ném lỗi và rollback cả đơn.**

DB khoá dòng khi update nên hai câu chạy tuần tự trên dòng đó, câu sau thấy `stock = 0` và không sửa gì. Đọc `stock` trong Java rồi `save` là lost update. Khi quy tắc phức tạp hơn một điều kiện `WHERE` thì dùng `@Version` có retry, hoặc `FOR UPDATE` khoá theo thứ tự id. Có test hai thread xuất phát cùng lúc để chứng minh.
:::

:::interview[Một method @Transactional gọi một bulk update rồi sửa một entity đã nạp, nhưng thay đổi sau không được lưu. Vì sao?]{level=senior}
**Bulk update được khai báo `@Modifying(clearAutomatically = true)`: nó xoá persistence context, entity đã nạp bị detach, nên dirty checking không còn thấy thay đổi.**

Không có exception nào, chỉ là không có câu SQL. Sửa: bỏ `clearAutomatically` (giữ `flushAutomatically` để thay đổi trước đó được flush trước câu bulk), hoặc nạp lại entity sau câu bulk, hoặc làm bulk update ở cuối. Viết test kiểm trạng thái DB sau method, không chỉ kiểm giá trị trả về.
:::

:::interview[Trang admin liệt kê đơn có phân trang và cần hiện số dòng của mỗi đơn. Bạn viết query thế nào?]{level=senior}
**Phân trang trên bảng `orders` không fetch collection, rồi lấy số dòng bằng một câu aggregate `group by order_id` cho các id của trang (hoặc subquery count trong projection).**

Fetch join hoặc entity graph trên collection cộng với `Pageable` làm Hibernate tải toàn bộ kết quả vào RAM rồi cắt trang (cảnh báo HHH90003004). Trang lịch sử một user, không phân trang hoặc ít đơn, thì entity graph một câu là ổn.
:::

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

---

Ghi chép dựa trên tài liệu khoá học của Hỏi Dân IT, viết lại và bổ sung theo cách hiểu của mình.
