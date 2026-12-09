**Request changes.** Endpoint danh sách nạp cả bảng đơn hàng mỗi lần gọi, bảng lớn lên là đủ làm sập service.

**Chặn merge**
- `OrderService.java:19` gọi `findAll(Sort)` không giới hạn, `OrderController.java:20` mở ra ngoài mà không có tham số phân trang: 2 triệu đơn là 2 triệu entity trên heap cho mỗi request.

**Nên sửa**
- `OrderService.java:23` và `:24` chạm vào `customer` và `items` lazy của từng đơn: tới 1 + 2N query (N+1) khi map sang DTO.

**Điểm tốt**
- Endpoint trả record `OrderSummaryResponse` gọn thay vì entity, API contract không phụ thuộc mapping.
- Query chạy trong transaction `readOnly` và sắp rõ ràng theo `createdAt`.

**Test nên thêm**
- `@DataJpaTest` với 50 đơn, đếm câu lệnh (Hibernate statistics) cho một trang: phải là 1 hoặc 2, không phải 101.
- Test controller xin `size=10000` chỉ nhận tối đa kích thước trang đã cấu hình.
