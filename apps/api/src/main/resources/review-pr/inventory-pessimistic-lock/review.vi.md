**Request changes.** Row lock giải quyết được bán vượt tồn kho, nhưng cách lấy và giữ lock sẽ biến đợt flash sale tới thành deadlock và cạn connection pool.

**Chặn merge**
- `CheckoutService.java:34-35`: lock theo thứ tự client gửi nên giỏ [A, B] và [B, A] deadlock nhau. Lock mọi SKU bằng một query sắp theo SKU.
- `CheckoutService.java:43`: gọi HTTP thanh toán trong transaction khi mọi row SKU đang bị lock; nhà cung cấp chậm 3 giây là mọi checkout chung SKU đứng chờ và Hikari cạn. Giữ hàng, commit, rồi mới thanh toán.

**Nên sửa**
- `CheckoutService.java:57-58`: retry trong cùng transaction không thể thành công; sau deadlock transaction đã bị huỷ hoặc rollback-only. Retry cả transaction từ bean bên ngoài.

**Điểm tốt**
- `PESSIMISTIC_WRITE` cộng kiểm tra tồn kho dưới lock là đúng công cụ cho bộ đếm hot không được âm.
- `CheckoutRequest` giới hạn số dòng và số lượng, một request không lock được hàng nghìn row.

**Test nên thêm**
- Hai checkout song song với giỏ [A, B] và [B, A] trên PostgreSQL thật (Testcontainers), dùng latch để cả hai cùng giữ lock đầu: cả hai phải thành công.
- Checkout với stub thanh toán ngủ 3 giây, đo thời gian chờ của checkout thứ hai cùng SKU.
