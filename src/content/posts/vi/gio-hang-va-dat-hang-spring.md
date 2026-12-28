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

Đêm flash sale còn một chiếc laptop. Hai người bấm "Đặt hàng" gần như cùng lúc và cả hai đều thấy trang cảm ơn. Cùng đêm, một khách mạng yếu bấm nút hai lần, sáng ra có hai đơn. Vài hôm sau admin sửa giá sản phẩm, kế toán gọi hỏi sao hoá đơn tháng trước cũng đổi số.

Ba chuyện này đều có cách chặn, và chuyện cuối dễ nhất nên làm trước.

## Giỏ là tờ nháp, đơn là hoá đơn đã in

Giỏ hàng khách còn sửa, nên mỗi dòng chỉ cần trỏ tới sản phẩm và giữ số lượng. Giá lấy từ bảng sản phẩm mỗi lần mở giỏ. Đơn hàng thì đã chốt: mỗi dòng chép lại tên và giá tại lúc đặt. Admin sửa giá hay xoá sản phẩm, hoá đơn cũ vẫn nguyên.

Vài ràng buộc nên đặt ngay trong database. Mỗi user một giỏ. Mỗi sản phẩm một dòng trong giỏ, nên bấm thêm lần nữa thì cộng số lượng vào dòng cũ. Bảng đơn đặt tên `orders`, vì `order` là từ khoá của SQL. Tiền để `BigDecimal` với cột `DECIMAL`; dùng `double` thì `0.1 + 0.2` ra `0.30000000000000004`, cộng vài nghìn đơn là lệch sổ.

Lấy id người dùng từ phiên đăng nhập, đừng lấy từ form gửi lên. Xoá một dòng cũng vậy: nạp giỏ của người đang đăng nhập rồi xoá trong đó, để không ai xoá được hàng trong giỏ người khác bằng cách đổi số trên URL.

## Bốn việc cùng xong hoặc cùng không

Khi khách bấm đặt, server xem lần bấm này đã có đơn chưa, trừ kho, ghi đơn, rồi xoá giỏ. Trừ kho rồi mà ghi đơn hỏng thì mất hàng, nên tất cả nằm trong một `@Transactional`.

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

Giỏ có ba món mà món thứ ba hết hàng thì exception làm transaction rollback: hai món đầu được trả về kho, giỏ còn nguyên, khách chỉ việc bỏ món kia ra. `OutOfStockException` phải là `RuntimeException`, vì mặc định Spring không rollback với checked exception.

## Chiếc laptop cuối cùng

Cách viết tự nhiên nhất là đọc tồn kho, so sánh, rồi ghi số mới. Hai request cùng đọc được số 1, cùng thấy đủ, cùng ghi 0. `@Transactional` không ngăn được chuyện này.

`decreaseStock` gộp cả kiểm lẫn trừ vào một câu lệnh, và trả về số dòng đã sửa:

```java
@Modifying(flushAutomatically = true)
@Query("update Product p set p.stock = p.stock - :qty where p.id = :id and p.stock >= :qty")
int decreaseStock(Long id, int qty);
```

Người tới sau phải chờ người trước commit, rồi database kiểm lại điều kiện với số mới. Kho còn 0 thì không dòng nào được sửa, bạn nhận về 0 và báo hết hàng.

Mình dùng cách này trước tiên vì nó ngắn và không phải thử lại. Khi quy tắc không gói được trong một câu `WHERE`, ví dụ còn phải xem hạn mức của khách, thì khoá dòng bằng `SELECT ... FOR UPDATE`, hoặc dùng cột `@Version` nếu ít khi đụng nhau. Hàng đang sốt mà dùng `@Version` thì phần lớn request phải làm lại. Cách nào cũng vậy, giỏ nhiều món thì trừ kho theo thứ tự id sản phẩm tăng dần. Hai đơn khoá cùng những món đó theo thứ tự ngược nhau là gặp [deadlock](https://steelreed.com/interview/transactions/database-deadlock-prevention/).

## Bấm hai lần vì mạng chậm

Khi mở trang đặt hàng, server sinh một `requestId` rồi giấu trong form. Bấm mấy lần thì mã vẫn thế, nên lần sau tìm thấy đơn cũ và trả lại đơn đó.

Hai cú bấm sát nhau thì cả hai có thể cùng thấy "chưa có đơn". Ràng buộc unique `(user_id, request_id)` chặn cái tới sau. Lúc này đừng vội báo lỗi cho khách. Bắt exception ở ngoài transaction, tìm lại đơn theo `requestId`, có thì trả về đơn đó. Làm vậy với cả `OutOfStockException`: nếu món vừa mua là món cuối, cú bấm thứ hai sẽ thấy hết hàng trong khi khách đã mua được rồi.

Đặt xong thì redirect sang trang cảm ơn, để F5 không gửi lại form.

Sau đó đơn sẽ đi qua các trạng thái từ `PENDING` tới `DELIVERED`. Gom việc đổi trạng thái vào một method biết bước nào được phép, và khi huỷ đơn thì cộng kho lại trong cùng transaction. Trang lịch sử mua hàng phân trang trên bảng `orders` trước rồi mới nạp các dòng, [phần 3](https://steelreed.com/posts/phan-trang-va-loc-dong-jpa-specification/) nói vì sao.

## Bài tập

### Bài 1: "Có @Transactional nên an toàn"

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
Test với PostgreSQL thật qua Testcontainers: kho 1, hai thread cùng gọi `reserve(id, 1)`, dùng `CountDownLatch` cho chúng xuất phát cùng lúc, rồi đếm số lần thành công. Bạn sẽ thấy 2, trong khi kho là 0. Nhìn mỗi cột tồn kho thì không thấy gì lạ, phải đếm đơn mới lộ.

Ở mức READ COMMITTED, mặc định của PostgreSQL, hai transaction cùng đọc 1 rồi cùng ghi 0, và lần ghi sau đè lần ghi trước. Lỗi này tên là lost update.

Sửa bằng câu `UPDATE` có điều kiện ở trên và kiểm số dòng trả về. Dùng `@Version` kèm thử lại, hoặc `@Lock(PESSIMISTIC_WRITE)` lúc đọc cũng được. Chạy lại test: 1 lần thành công, 1 lần hết hàng.
::::

### Bài 2: Đặt xong mà giỏ vẫn còn ba món

Ai đó đổi `decreaseStock` thành `@Modifying(clearAutomatically = true, flushAutomatically = true)`. Từ đó đặt hàng vẫn thành công, đơn đúng, nhưng giỏ không được xoá. Không có exception nào. Chuyện gì xảy ra?

::::deep[Lời giải Bài 2]
`clearAutomatically` gọi `EntityManager.clear()` sau câu `UPDATE`. Hibernate quên hết những entity đã nạp, trong đó có `Cart` lấy ra ở đầu method. `cart.clear()` sau đó chỉ sửa một object bình thường trong bộ nhớ, không ai theo dõi nó để sinh lệnh `DELETE`.

Bỏ `clearAutomatically`, giữ `flushAutomatically`. Cần đọc số tồn mới của sản phẩm thì `entityManager.refresh(product)`. Thêm vào test đặt hàng một dòng kiểm `cartItems.count() == 0`, vì lỗi kiểu này không bao giờ tự báo.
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
