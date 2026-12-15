## Tóm tắt

Tối Black Friday (27/11, 12:01–12:41 UTC), cổng thanh toán PayGate chậm từ 150 ms lên khoảng 600 ms. checkout-service gọi PayGate bên trong transaction database, nên mỗi lượt checkout giữ một connection của pool suốt thời gian chờ PayGate. Pool 10 connection của mỗi pod cạn, request chờ quá connection timeout 1000 ms và nhận 503. Khoảng 38% lượt checkout thất bại trong 40 phút. Suốt thời gian đó Postgres gần như rảnh.

## Diễn biến (UTC)

| Giờ | Sự kiện |
| --- | --- |
| 12:00 | PayGate bắt đầu chậm (trang trạng thái của họ đăng lúc 12:19) |
| 12:01 | Cảnh báo `Slow call POST /v2/charges`; Hikari pending tăng từ 0 lên 20 |
| 12:02 | Lỗi `Connection is not available, request timed out after 1000ms` đầu tiên; 5xx tăng |
| 12:06 | Alert CheckoutHighErrorRate (SEV2) bắn ở mức 31,8% |
| 12:08 | On-call nhận INC-2311 |
| 12:11 | Autoscaler không làm gì: CPU 38%, pod đang chờ chứ không bận tính |
| 12:13 | Loại trừ Postgres: CPU 13%, không có query chậm, nhưng có 55–60 phiên "idle in transaction" |
| 12:16 | jstack: cả 10 thread đang giữ connection đều kẹt trong `PayGateClient.charge`, được gọi từ bên trong `TransactionTemplate.execute` |
| 12:41 | PayGate hồi phục; hàng chờ của pool hết sau vài giây, hết lỗi |
| 12:44 | Alert tự đóng |
| +1 ngày | Deploy bản sửa: đưa lời gọi PayGate ra khỏi transaction |

## Nguyên nhân gốc

`CheckoutService.checkout` bọc cả luồng (giữ hàng, tạo đơn, **trừ tiền thẻ**, ghi kết quả) trong một `tx.execute(...)`. Một transaction giữ chặt một connection từ lúc bắt đầu tới lúc commit, nên mỗi checkout giữ connection trong "vài ms SQL + độ trễ của PayGate".

Thông lượng của pool là `số connection / thời gian giữ`. Ở 150 ms: 10 / 0,165 s ≈ 60 checkout/giây mỗi pod, dư sức cho mức đỉnh khoảng 30/giây. Ở 600 ms: 10 / 0,615 s ≈ 16/giây, thấp hơn tải, nên hàng đợi dồn lên, và request nào chờ đủ 1000 ms thì Hikari ném lỗi. Database không hề chịu tải: các connection ở trạng thái "idle in transaction", tức đã mượn nhưng không chạy SQL nào.

## Cách sửa

Không bao giờ giữ connection qua một lời gọi mạng. Tách checkout thành hai transaction ngắn, lời gọi PayGate nằm giữa:

```java
Order order = tx.execute(() -> {           // ~5 ms
    if (!inventory.reserve(sku, qty)) throw new OutOfStockException(sku);
    return orders.insertPending(customerId, sku, qty, amount);
});
PaymentResult payment = payments.charge(order.id(), customerId, order.amountCents()); // không giữ connection
return tx.execute(() -> {                  // ~5 ms
    if (payment.approved()) { orders.markPaid(order.id(), payment.reference()); return paid(order); }
    inventory.release(sku, qty);
    orders.markPaymentFailed(order.id());
    return failed(order);
});
```

Giữa hai transaction có trạng thái mới PENDING_PAYMENT. Nếu pod chết sau khi đã trừ tiền, job đối soát xử lý các đơn PENDING_PAYMENT quá 5 phút theo dữ liệu của PayGate (idempotent theo mã đơn).

Vì sao không dùng các cách sửa nhanh: tăng pool chỉ dời ngưỡng (60 → 120 connection vượt 100 slot của Postgres); tăng connection timeout biến 503 thành treo 5 giây và kéo cạn thread Tomcat ngay sau đó; retry khi pool timeout làm hàng đợi dài thêm.

## Phòng ngừa

- Luật review code và test ArchUnit: không gọi `PaymentClient` / `RestClient` / `HttpClient` bên trong `@Transactional` hay `TransactionTemplate`.
- Alert khi Hikari `pending > 0 trong 1 phút` và khi Postgres có phiên `idle in transaction > 500 ms`: cả hai đã lộ lỗi thiết kế từ nhiều tuần trước (ngày thường vẫn có khoảng 25 phiên idle in transaction).
- Đặt `idle_in_transaction_session_timeout` cho role của checkout, và timeout rõ ràng cho client PayGate (800 ms) kèm circuit breaker.
- Load test checkout với stub cổng thanh toán chậm (600 ms, 2 s) trước mỗi đợt cao điểm.

## Phỏng vấn: "Kể về một sự cố bạn từng xử lý"

**Tình huống**: Black Friday, checkout trả 503 cho gần 40% đơn trong lúc cổng thanh toán chậm. **Nhiệm vụ**: tôi trực on-call; phải cầm máu, rồi tìm hiểu vì sao một bên thứ ba chậm lại kéo sập hệ thống của mình. **Hành động**: dashboard loại trừ database (CPU 13%, không có query chậm) nhưng cho thấy 60 phiên idle in transaction và pool có 20 thread đang chờ. Thread dump cho thấy mọi thread giữ connection đều kẹt trong lời gọi HTTP tới cổng thanh toán, ngay trong transaction của chúng tôi. Sự cố dịu đi khi cổng thanh toán hồi phục; bản sửa tách checkout thành hai transaction ngắn với lời gọi ở giữa, thêm trạng thái PENDING_PAYMENT và job đối soát. **Kết quả**: đợt cao điểm sau, cổng thanh toán lại chậm tới 900 ms nhưng tỉ lệ lỗi của chúng tôi vẫn dưới 0,1%; chúng tôi thêm luật ArchUnit và alert cho pool và idle in transaction.

## Người phỏng vấn thường hỏi tiếp

- *Sao không tăng pool cho xong?* Thông lượng là số connection / thời gian giữ; thời gian giữ mới là lỗi. Thêm connection mỗi pod còn nhân lên theo số pod và chạm `max_connections`.
- *Nếu pod chết giữa lúc đã trừ tiền và lúc ghi kết quả?* Đơn nằm ở PENDING_PAYMENT; job đối soát hỏi cổng thanh toán theo mã đơn (idempotency key) rồi chốt trạng thái.
- *Làm sao phát hiện sớm hơn?* Phiên idle in transaction và Hikari pending đã khác 0 ngay cả ngày thường; alert trên hai chỉ số này, cộng load test với stub cổng thanh toán chậm.
- *Sao không cho thanh toán chạy bất đồng bộ?* Làm được (outbox + webhook), nhưng đổi hợp đồng API (app đang chờ trạng thái cuối). Hai transaction ngắn giữ nguyên hợp đồng mà vẫn sửa đúng chỗ tốn tài nguyên.
