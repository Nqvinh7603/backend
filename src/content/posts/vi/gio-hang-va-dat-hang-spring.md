---
title: "Giỏ hàng và đặt hàng với Spring: mô hình, transaction và chống bán quá kho"
description: "Thiết kế Cart, CartItem, Order, OrderLine; gộp dòng khi thêm cùng sản phẩm; tiền bằng BigDecimal; đặt hàng trong một transaction có requestId chống bấm hai lần, trừ kho nguyên tử, rollback khi hết hàng; trạng thái đơn và lịch sử mua không N+1. Kèm lab Spring Boot 3 chạy bằng test."
date: 2026-11-18
area: spring
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot, jpa, transaction, idempotency, e-commerce]
---

> Cụm bài **Spring MVC từ đầu đến cuối**: [1. DispatcherServlet và view](/posts/spring-mvc-dispatcherservlet-va-view) · **2. Giỏ hàng và đặt hàng** · [3. Phân trang và lọc động](/posts/phan-trang-va-loc-dong-jpa-specification)

:::summary
```mermaid
flowchart LR
  R["POST /orders + requestId"] --> D{"Đã có đơn?"}
  D -->|"có"| O["Trả đơn cũ"]
  D -->|"chưa"| U["UPDATE stock WHERE stock >= qty"]
  U -->|"0 dòng"| X["Hết hàng: rollback"]
  U -->|"1 dòng"| C["Tạo đơn, xoá giỏ, commit"]
```

- Giỏ chứa **tham chiếu** tới sản phẩm (giá hiện tại); dòng đơn **chụp lại** tên và giá lúc đặt.
- Thêm cùng sản phẩm hai lần thì cộng số lượng; số trên icon giỏ là giá trị tính ra, không lưu cột.
- Tiền dùng `BigDecimal`; tổng đơn cộng ngay khi thêm dòng, tính một chỗ.
- Đặt hàng là **một transaction**: kiểm `requestId`, trừ kho bằng `UPDATE ... WHERE stock >= :qty`, tạo đơn, xoá giỏ.
- `@Modifying(clearAutomatically = true)` detach giỏ đã nạp: thay đổi mất mà không báo lỗi.

**Đọc tiếp nếu:** bạn đang làm checkout, hoặc từng thấy hai đơn sau một lần bấm "Đặt hàng".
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
| Optimistic `@Version` | Quy tắc phức tạp, ít contention | Hàng hot retry liên tục |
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

## 1. Vấn đề

Flash sale còn **1 chiếc** laptop, 2 người cùng bấm "Đặt hàng": cả hai thành công, kho thành -1. Cùng hôm, một khách bấm hai lần vì mạng chậm và nhận hai đơn. Admin đổi giá sau đó, hoá đơn cũ cũng đổi theo vì dòng đơn không lưu giá.

## 2. Ý chính

Giỏ hàng là tờ nháp khách tự sửa. Đơn hàng là hoá đơn đã in: giá cố định, chỉ in khi kho còn hàng.

| Bảng | Constraint quan trọng | Vì sao |
| --- | --- | --- |
| `cart` | `user_id` unique | mỗi user một giỏ |
| `cart_item` | unique `(cart_id, product_id)` | một sản phẩm một dòng |
| `orders` | unique `(user_id, request_id)` | chống hai đơn từ một lần bấm |
| `order_line` | `product_name`, `unit_price` not null | ảnh chụp lúc đặt, cho hoá đơn và đối soát |

Đặt tên bảng `orders`: `order` là từ khoá SQL. User id lấy từ principal, không từ form, nếu không người khác thêm được hàng vào giỏ của mình. Xoá dòng thì nạp **giỏ của user hiện tại** rồi xoá, không xoá theo id gửi lên.

### 2.1 Trừ kho bằng cách nào?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `UPDATE ... WHERE stock >= :qty` | quy tắc gói được trong `WHERE` | cần đọc dữ liệu khác rồi mới quyết |
| Optimistic (`@Version`) | quy tắc phức tạp, ít contention | hàng hot: retry liên tục |
| Pessimistic (`SELECT ... FOR UPDATE`) | cần suy luận đơn giản | giữ khoá lâu; nhiều sản phẩm thì khoá theo `product_id` tăng dần |
| Giỏ trong session | khách vãng lai | cần giỏ bền, qua nhiều thiết bị |

Giỏ trong session chỉ giữ **id** và số lượng, không giữ entity JPA. Đăng nhập thì gộp từng dòng vào giỏ DB.

## 3. Trong Java

Một `@Transactional`, ném exception unchecked là mọi thứ rollback.

```java
@Transactional
public ShopOrder placeOrder(Long userId, CheckoutForm form) {
    var existing = orders.findByUserIdAndRequestId(userId, form.requestId());
    if (existing.isPresent()) return existing.get();               // bấm lần hai: trả đơn cũ

    Cart cart = carts.findByUserId(userId).orElseThrow();
    var order = new ShopOrder(userId, form.requestId(), form.receiver());
    for (CartItem item : cart.items()) {
        int changed = products.decreaseStock(item.productId(), item.quantity());
        if (changed == 0) throw new OutOfStockException(item.productId());   // rollback cả đơn
        order.addLine(item.productName(), item.unitPrice(), item.quantity()); // cộng tổng ngay
    }
    cart.clear();                                                  // dirty checking xoá cart_item
    return orders.save(order);
}
// 2 người mua món cuối: một người nhận đơn, người kia OutOfStockException, kho = 0
```

`decreaseStock` là `@Modifying(flushAutomatically = true) @Query("update Product p set p.stock = p.stock - :qty where p.id = :id and p.stock >= :qty")`. Unique `(user_id, request_id)` bắt hai request song song cùng thấy "chưa có"; bắt `DataIntegrityViolationException` rồi đọc lại đơn. Đặt xong thì redirect (Post/Redirect/Get) để F5 không gửi lại form.

::::deep[Tiền, trạng thái đơn và trang lịch sử]
- `0.1 + 0.2` ra `0.30000000000000004` với `double`. Dùng `BigDecimal` tạo từ chuỗi hoặc `valueOf`, so bằng `compareTo` (`equals` coi `2.0` khác `2.00`), cột `DECIMAL`.
- Trạng thái đơn là máy trạng thái nhỏ: `PENDING → CONFIRMED → SHIPPING → DELIVERED`, huỷ được từ `PENDING` hoặc `CONFIRMED`. `changeStatus` ném lỗi khi chuyển sai; huỷ đơn đã trừ kho thì cộng kho lại trong cùng transaction.
- Lịch sử mua: `@EntityGraph(attributePaths = "lines")` cho một câu `left join` thay vì N+1.
- Đừng đặt `@EntityGraph` fetch collection trên query có `Pageable`: Hibernate 6 cảnh báo `HHH90003004` và cắt trang **trong RAM** sau khi tải mọi đơn. Phân trang trên `orders` không fetch dòng, hoặc lấy trang id trước rồi nạp dòng bằng `where order_id in (...)`.
::::

## 4. Làm việc với AI

**Giao cho AI:** entity và repository, trang Thymeleaf, test tích hợp với Testcontainers cho hai người mua song song.

**Tự kiểm trong code AI viết:**

- [ ] Trừ kho bằng `UPDATE` có điều kiện hoặc lock, không phải `findById` rồi `setStock`.
- [ ] Có `requestId` và unique `(user_id, request_id)`.
- [ ] Dòng đơn lưu tên và giá; dòng giỏ không lưu giá.
- [ ] Không có `double` cho tiền; tổng tính một chỗ.
- [ ] Không có `clearAutomatically = true` trong method còn dùng entity đã nạp.

## 5. Bài tập

### Bài 1: Duyệt trừ kho "an toàn"

AI viết, mô tả "có `@Transactional` nên không bán quá kho". Tìm lỗi, nêu test chứng minh, sửa.

```java
@Transactional
public void reserve(Long productId, int qty) {
    Product p = products.findById(productId).orElseThrow();
    if (p.getStock() < qty) throw new OutOfStockException(productId);
    p.setStock(p.getStock() - qty);
}
```

::::deep[Lời giải Bài 1]
Check-then-act: hai transaction cùng đọc `stock = 1`, cùng thấy đủ, cùng ghi `0`. Ở READ COMMITTED (mặc định PostgreSQL) đây là **lost update**: kho về 0 nhưng có hai đơn.

Test: Testcontainers PostgreSQL, kho 1, hai thread gọi `reserve(id, 1)` qua `CountDownLatch`, đếm số lần thành công: ra 2.

Sửa: `UPDATE product SET stock = stock - :qty WHERE id = :id AND stock >= :qty`, kiểm số dòng bị sửa; hoặc `@Version` và retry; hoặc `@Lock(PESSIMISTIC_WRITE)` khi đọc.
::::

### Bài 2: Đọc sự cố giỏ không rỗng

Sau khi đổi `decreaseStock` sang `@Modifying(clearAutomatically = true, flushAutomatically = true)`, test báo: đặt hàng thành công, đơn đúng, nhưng giỏ vẫn còn 3 món. Không exception nào. Chẩn đoán, sửa.

::::deep[Lời giải Bài 2]
`clearAutomatically` gọi `EntityManager.clear()` sau câu `UPDATE`, nên `Cart` nạp ở đầu method bị **detach**. `cart.clear()` sau đó chỉ sửa object trong bộ nhớ; dirty checking không còn theo dõi nó, không sinh `DELETE` nào.

Sửa: chỉ giữ `flushAutomatically`. Nếu cần số tồn mới của `Product` thì `entityManager.refresh(product)`. Thêm test kiểm `cartItems.count() == 0` sau khi đặt hàng.
::::

## Tóm tắt

- Dòng đơn chụp tên và giá; dòng giỏ thì không.
- Đặt hàng: `requestId`, `UPDATE` có điều kiện, tạo đơn, xoá giỏ trong một transaction.
- Unique constraint là lưới an toàn cuối cho check-then-act.
- Tiền dùng `BigDecimal`, tổng tính một chỗ.
- `clearAutomatically` detach entity đã nạp; chỉ dùng `flushAutomatically`.

Đọc thêm: [Phần 3: Phân trang và lọc động](/posts/phan-trang-va-loc-dong-jpa-specification).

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
