---
title: "Giỏ hàng và đặt hàng với Spring: mô hình, transaction và chống bán quá kho"
description: "Còn đúng một chiếc laptop mà hai người đều đặt được, một khách khác bấm hai lần thì nhận hai đơn. Dựng giỏ hàng và đặt hàng bằng Spring sao cho kho không bị bán quá, bấm lại không sinh đơn mới, và hoá đơn cũ không đổi khi giá đổi."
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
Giỏ hàng trỏ tới sản phẩm nên giá luôn mới, còn dòng đơn chép lại tên và giá lúc đặt để hoá đơn không đổi về sau. Đặt hàng là một transaction: trừ kho bằng một câu `UPDATE` có điều kiện, tạo đơn, xoá giỏ, lỗi ở đâu thì tất cả quay về như cũ. Mỗi lần mở trang đặt hàng có một `requestId`, và ràng buộc unique trong database bảo đảm bấm hai lần vẫn chỉ một đơn.
:::

::::sheet
### Thiết kế bảng giỏ hàng và đơn hàng
Giỏ trỏ tới sản phẩm nên luôn hiện giá mới nhất. Đơn chép lại tên và giá lúc đặt nên không đổi theo giá mới.

- `cart`: `user_id` unique, mỗi user có một giỏ
- `cart_item`: unique `(cart_id, product_id)`, mỗi sản phẩm một dòng
- `orders`: unique `(user_id, request_id)`, chặn đơn trùng
- `order_line`: chép `product_name`, `unit_price` lúc đặt

### Thêm sản phẩm vào giỏ hàng
`Cart.add` cộng số lượng nếu sản phẩm đã có trong giỏ. Số trên icon giỏ do `totalQuantity()` tính ra, không lưu thành cột.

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

### Lưu giỏ hàng trong session hay database
Nhiều web dùng cả hai. Khách chưa đăng nhập dùng session, đăng nhập xong thì gộp vào giỏ trong database bằng `Cart.add`. User id lấy từ principal, không lấy từ form.

| Nơi lưu | Ưu điểm | Nhược điểm |
| --- | --- | --- |
| Session | Khách chưa đăng nhập dùng được | Mất khi hết hạn, chỉ dùng trên một thiết bị |
| Database | Không mất, dùng trên nhiều thiết bị | Mỗi thao tác tốn một lần ghi |

### Đặt hàng trong một transaction
Tìm đơn cũ, trừ kho, tạo đơn và xoá giỏ nằm trong một `@Transactional`. Có món hết hàng thì `OutOfStockException` làm Spring **rollback** tất cả.

```mermaid
flowchart TD
  A["POST /orders + requestId"] --> B{"Đã có đơn với requestId?"}
  B -->|có| C["Trả đơn cũ"]
  B -->|chưa| D["UPDATE stock WHERE stock >= qty"]
  D -->|"0 dòng"| E["Hết hàng: rollback"]
  D -->|"1 dòng"| F["INSERT orders, order_line"]
  F --> G["Xoá giỏ, redirect /orders/thanks"]
```

### Trừ kho bằng UPDATE có điều kiện, @Version hay FOR UPDATE
**UPDATE có điều kiện** kiểm và trừ kho trong một câu lệnh, nên dùng trước tiên. Hai cách kia dành cho quy tắc không viết được trong `WHERE`.

| Cách | Hợp khi | Nhược điểm |
| --- | --- | --- |
| `UPDATE ... WHERE stock >= :qty` | Quy tắc viết được trong `WHERE` | Phải tự kiểm số dòng trả về |
| Optimistic `@Version` | Quy tắc phức tạp, ít đụng nhau | Hàng bán chạy phải thử lại nhiều |
| `SELECT ... FOR UPDATE` | Quy tắc phức tạp, hay đụng nhau | Request sau phải chờ, có thể deadlock |

### Ghi nhớ
- Tiền dùng `BigDecimal` với cột `DECIMAL`, không dùng `double`.
- Đặt tên bảng `orders` vì `ORDER` là từ khoá SQL.
- Ràng buộc unique chặn đơn trùng khi hai request chạy cùng lúc.
- Đổi trạng thái đơn trong một method chỉ cho phép bước hợp lệ.
### Điểm phỏng vấn
- Vì sao dòng đơn chép lại giá? → Để giá đổi về sau không làm đổi đơn cũ.
- Chống đơn trùng thế nào? → Form gửi `requestId`, database có unique `(user_id, request_id)`.
- Hai người cùng mua món cuối thì sao? → `UPDATE ... WHERE stock >= :qty` trả về 0 dòng cho người đến sau.
### Lỗi thường gặp
- Bật `clearAutomatically = true` làm giỏ không được xoá mà không báo lỗi.
- Lưu tổng số lượng thành cột rồi tự cộng trừ, lâu dần bị lệch.
- Dùng `@EntityGraph` nạp collection cùng `Pageable` khiến Hibernate phân trang trong bộ nhớ.
::::

Đêm flash sale còn một chiếc laptop. Hai người bấm "Đặt hàng" gần như cùng lúc và cả hai đều thấy trang cảm ơn. Một khách mạng yếu bấm nút hai lần, sáng ra có hai đơn. Vài hôm sau admin sửa giá sản phẩm, hoá đơn tháng trước cũng đổi số.

## Thiết kế bảng giỏ hàng và đơn hàng

**Giỏ hàng trỏ tới sản phẩm để lấy giá mới nhất. Đơn hàng chép lại tên và giá lúc đặt để hoá đơn cũ không đổi.**

| Quy tắc đặt trong database | Vì sao |
| --- | --- |
| Mỗi user một giỏ, mỗi sản phẩm một dòng trong giỏ | Bấm thêm lần nữa thì cộng số lượng vào dòng cũ |
| Bảng đơn tên `orders` | `order` là từ khoá của SQL |
| Tiền để `BigDecimal` với cột `DECIMAL` | Với `double`, `0.1 + 0.2` ra `0.30000000000000004` |

Lấy id người dùng từ phiên đăng nhập, đừng lấy từ form. Khi xoá một dòng, nạp giỏ của người đang đăng nhập rồi xoá trong đó. Nhờ vậy không ai xoá được hàng của người khác bằng cách đổi số trên URL.

## Đặt hàng trong một @Transactional

**Trừ kho, ghi đơn và xoá giỏ nằm trong một `@Transactional`, để lỗi ở bước nào thì cả ba cùng được huỷ.**

```mermaid
flowchart LR
  R["POST /orders + requestId"] --> D{"Đã có đơn?"}
  D -->|"có"| O["Trả đơn cũ"]
  D -->|"chưa"| U["UPDATE stock WHERE stock >= qty"]
  U -->|"0 dòng"| X["Hết hàng: rollback"]
  U -->|"1 dòng"| C["Tạo đơn, xoá giỏ, commit"]
```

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

Giỏ có ba món mà món thứ ba hết hàng thì hai món đầu được trả về kho, giỏ còn nguyên. `OutOfStockException` phải là `RuntimeException`, vì mặc định Spring không rollback với checked exception.

## Trừ kho bằng UPDATE có điều kiện để không bán quá

**Kiểm và trừ kho trong một câu `UPDATE`. Trả về 0 dòng nghĩa là hết hàng.**

Nếu đọc tồn kho, so sánh rồi mới ghi, hai request cùng đọc được số 1 và cùng ghi 0. `@Transactional` không ngăn được chuyện này.

```java
@Modifying(flushAutomatically = true)
@Query("update Product p set p.stock = p.stock - :qty where p.id = :id and p.stock >= :qty")
int decreaseStock(Long id, int qty);
```

Người tới sau phải chờ người trước commit, rồi database kiểm lại điều kiện với số mới.

| Cách | Dùng khi |
| --- | --- |
| `UPDATE` có điều kiện | Mặc định, vì ngắn và không phải thử lại |
| `SELECT ... FOR UPDATE` | Quy tắc không viết được trong `WHERE`, như phải xem hạn mức của khách |
| Cột `@Version` | Như trên, và ít khi có hai request cùng sửa một sản phẩm. Hàng nhiều người mua thì phần lớn request phải làm lại |

Cách nào cũng vậy, trừ kho theo thứ tự id sản phẩm tăng dần. Hai đơn khoá cùng những món đó theo thứ tự ngược nhau là gặp [deadlock](https://steelreed.com/interview/transactions/database-deadlock-prevention/).

## Chống đặt hàng trùng bằng requestId và ràng buộc unique

**Mỗi lần mở trang đặt hàng có một `requestId`. Bấm nhiều lần vẫn là mã đó, nên server trả lại đơn cũ.**

1. Server sinh `requestId` và giấu trong form.
2. Hai lần bấm sát nhau có thể cùng thấy "chưa có đơn". Ràng buộc unique `(user_id, request_id)` chặn request tới sau.
3. Bắt exception ở ngoài transaction, tìm lại đơn theo `requestId`, có thì trả về đơn đó.
4. Làm vậy với cả `OutOfStockException`, vì lần bấm đầu có thể đã mua mất món cuối.
5. Đặt xong thì redirect sang trang cảm ơn, để F5 không gửi lại form.

Gom việc đổi trạng thái đơn, từ `PENDING` tới `DELIVERED`, vào một method biết bước nào được phép. Huỷ đơn thì cộng kho lại trong cùng transaction. Trang lịch sử mua hàng thì phân trang trên `orders` trước rồi mới nạp các dòng, [phần 3](https://steelreed.com/posts/phan-trang-va-loc-dong-jpa-specification/) nói vì sao.

## Bài tập

### Bài 1: Viết test bán quá kho dù đã có @Transactional

AI viết method giữ hàng này và ghi "có `@Transactional` nên không bán quá kho". Viết test chứng minh là sai, rồi sửa.

```java
@Transactional
public void reserve(Long productId, int qty) {
    Product p = products.findById(productId).orElseThrow();
    if (p.getStock() < qty) throw new OutOfStockException(productId);
    p.setStock(p.getStock() - qty);
}
```

::::deep[Lời giải Bài 1]
Test với PostgreSQL thật qua Testcontainers: kho 1, hai thread cùng gọi `reserve(id, 1)`, dùng `CountDownLatch` cho chúng xuất phát cùng lúc, rồi đếm số lần thành công. Bạn sẽ thấy 2, trong khi kho là 0. Nếu chỉ nhìn cột tồn kho thì không thấy gì lạ, phải đếm số lần thành công mới phát hiện ra lỗi.

Ở mức READ COMMITTED, mặc định của PostgreSQL, hai transaction cùng đọc 1 rồi cùng ghi 0, và lần ghi sau đè lần ghi trước. Lỗi này tên là lost update.

Sửa bằng câu `UPDATE` có điều kiện ở trên và kiểm số dòng trả về. Dùng `@Version` kèm thử lại, hoặc `@Lock(PESSIMISTIC_WRITE)` lúc đọc cũng được. Chạy lại test: 1 lần thành công, 1 lần hết hàng.
::::

### Bài 2: Giỏ hàng không được xoá sau khi bật clearAutomatically

Ai đó đổi `decreaseStock` thành `@Modifying(clearAutomatically = true, flushAutomatically = true)`. Từ đó đặt hàng vẫn thành công, đơn đúng, nhưng giỏ không được xoá. Không có exception nào. Chuyện gì xảy ra?

::::deep[Lời giải Bài 2]
`clearAutomatically` gọi `EntityManager.clear()` sau câu `UPDATE`. Hibernate ngừng theo dõi mọi entity đã nạp, trong đó có `Cart` lấy ra ở đầu method. `cart.clear()` sau đó chỉ sửa một object bình thường trong bộ nhớ, nên Hibernate không sinh lệnh `DELETE`.

Bỏ `clearAutomatically`, giữ `flushAutomatically`. Cần đọc số tồn mới của sản phẩm thì `entityManager.refresh(product)`. Thêm vào test đặt hàng một dòng kiểm `cartItems.count() == 0`, vì lỗi này không ném exception nào.
::::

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
