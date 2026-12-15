## Tóm tắt

Sáng 14/10 (02:10–02:44 UTC), bản phát hành 2026.10.2 đổi page size mặc định của màn hình Đơn hàng (back-office) từ 20 lên 200. GET /api/orders chậm từ 120 ms lên 1–4 s (p99 3,8 s), số câu SQL/giây của order-service tăng gần 7 lần dù lưu lượng không đổi. Nguyên nhân là N+1: mapper đọc khách hàng và dòng hàng (quan hệ LAZY) cho từng đơn, nên một trang 200 dòng chạy 402 câu SQL. Khoảng 40 nhân viên CSKH và vận hành bị chậm trong 34 phút; khách mua hàng không bị ảnh hưởng.

## Diễn biến (UTC)

| Giờ | Sự kiện |
| --- | --- |
| 02:08 | Argo CD triển khai 2026.10.2 (ADM-412: page size mặc định 20 → 200) |
| 02:10 | Cả 2 pod chạy bản mới; p99 tăng lên 1–4 s, câu SQL/giây từ khoảng 400 lên 2.600 |
| 02:14 | autovacuum bảng `orders` (không liên quan, xong trong 4 s) |
| 02:20 | Alert OrdersListSlow (SEV3) bắn: p99 3,6 s |
| 02:22 | On-call nhận INC-1027 |
| 02:24 | pgwatch: CPU Postgres 61% (order-service 46%, reporting phẳng 14%), không có query chậm, index `orders_created_at_idx` vẫn được dùng; câu chạy nhiều nhất là `customers where id=$1`, 1.204 lần/giây |
| 02:27 | Trace một request 3,4 s: 402 span SELECT, chờ connection 2,5 s, serialize JSON 6 ms |
| 02:31 | Bật `org.hibernate.SQL` một phút: cùng một traceId có 1 câu orders, 1 câu count, rồi 200 × customers và 200 × order_items |
| 02:33 | jstack: thread bận đều nằm trong lazy init, gọi từ `OrderSummaryMapper.toSummary` dòng 13 và 14 |
| 02:41–02:44 | Giảm thiểu: override page size mặc định về 20, khởi động lại 2 pod; p99 về 120 ms |
| 02:47 | Alert tự đóng |
| 15/10 | Deploy bản sửa N+1 (3 câu SQL mỗi trang), bật lại 200: p99 95 ms |

## Nguyên nhân gốc

`OrderRepository.findPage` chỉ đọc bảng `orders`; `customer` và `items` của `Order` là `FetchType.LAZY`. `OrderSummaryMapper.toSummary` gọi `order.getCustomer().getName()` và `order.getItems().size()`, mỗi lệnh kích hoạt một câu SELECT cho từng dòng. Một trang tốn `2 + 2 × size` câu: 42 câu khi size=20 (lãng phí nhưng chưa ai để ý), 402 câu khi size=200.

Mỗi câu chỉ khoảng 1,3 ms, nên không có "query chậm" nào để bắt. Cái giá nằm ở số round trip: 402 × 1,3 ms cộng lazy init, và cả thời gian đó request giữ một connection, nên pool bận 9–10/10 và các request sau phải xếp hàng. Pool bận là hệ quả, không phải nguyên nhân.

## Cách sửa

Lấy đúng dữ liệu cần cho cả trang bằng số câu cố định: JOIN FETCH customer cùng câu lấy trang, đếm dòng hàng của cả trang bằng một câu `group by`.

```java
Page<Order> result = orders.findPageWithCustomer(page, size);           // JOIN FETCH + count
List<Long> ids = result.content().stream().map(Order::getId).toList();
Map<Long, Integer> itemCounts = orderItems.countByOrderIdIn(ids);        // where order_id in (...) group by
return OrderPageDto.of(result.map(o -> mapper.toSummary(o, itemCounts.getOrDefault(o.getId(), 0))));
```

3 câu SQL mỗi trang, dù size là 10 hay 200. Không JOIN FETCH luôn `items`: fetch collection kèm phân trang làm Hibernate tải hết rồi cắt trang trong bộ nhớ (HHH90003004).

Vì sao không dùng cách sửa nhanh: hạ page size chỉ giấu lỗi (vẫn 42 câu mỗi trang) và phá yêu cầu của product; cache tên khách vẫn N+1 với mọi khách chưa có trong cache; `findAll()` khách hàng đọc 480.000 dòng mỗi request; tăng pool đẩy thêm tải lên database đang 61% CPU.

## Phòng ngừa

- Test đếm câu SQL (datasource-proxy / Hibernate Statistics) cho mọi endpoint danh sách: số câu không được tăng theo page size.
- Alert theo tỉ lệ câu SQL trên mỗi request (`sql statements / request > 20`), không chỉ theo độ trễ.
- Bật `hibernate.default_batch_fetch_size` làm lưới an toàn cho các lazy load còn sót.
- Review: mapper và DTO không được đi qua quan hệ LAZY; dữ liệu cần cho màn hình phải được lấy rõ ràng trong query.
- Thay đổi page size hay giới hạn dữ liệu là thay đổi hiệu năng: load test với dữ liệu cỡ production trước khi phát hành.

## Phỏng vấn: "Kể về một sự cố bạn từng xử lý"

**Tình huống**: sau một bản phát hành tăng page size mặc định từ 20 lên 200, màn hình Đơn hàng nội bộ chậm từ 120 ms lên gần 4 s. **Nhiệm vụ**: tôi trực on-call; cần làm màn hình dùng lại được và tìm vì sao một thay đổi cấu hình nhỏ lại tốn kém vậy. **Hành động**: lưu lượng phẳng nhưng số câu SQL tăng gần 7 lần, và không có query chậm, nên tôi nghi số lượng chứ không phải tốc độ. Bật log SQL một phút cho thấy một request chạy 402 câu: 1 câu lấy trang rồi 200 cặp select khách hàng và dòng hàng. Tôi giảm thiểu bằng cách tạm hạ page size về 20, rồi sửa mapper dùng JOIN FETCH và một câu đếm `group by`. **Kết quả**: 3 câu SQL mỗi trang, p99 95 ms với trang 200 dòng; nhóm thêm test đếm câu SQL vào CI cho mọi endpoint danh sách.

## Người phỏng vấn thường hỏi tiếp

- *Sao không đổi sang EAGER cho nhanh?* EAGER áp cho mọi nơi đọc `Order`, kể cả chỗ không cần, và với query JPQL vẫn bị N+1 (Hibernate chạy thêm câu sau khi đọc). Nên giữ LAZY và fetch rõ ràng theo từng use case.
- *JOIN FETCH collection kèm phân trang có vấn đề gì?* Hibernate không thể `limit` trên kết quả đã nhân dòng, nên tải hết rồi cắt trong bộ nhớ (cảnh báo HHH90003004). Lấy trang theo id trước, rồi fetch collection theo danh sách id.
- *`default_batch_fetch_size` có đủ không?* Nó gộp lazy load thành `where id in (...)` theo lô, biến 400 câu thành khoảng 10. Là lưới an toàn tốt, nhưng màn hình danh sách vẫn nên có query riêng chỉ lấy đúng cột cần (projection).
- *Làm sao phát hiện trước khi lên production?* Test đếm câu SQL với dữ liệu nhiều hơn 1 trang, và metric số câu SQL mỗi request trên dashboard.
