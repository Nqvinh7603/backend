# Trả entity ra API làm Jackson lặp vô hạn

Controller trả thẳng entity `Order`. Jackson serialize `getItems()`, mỗi `OrderItem` giờ có `getOrder()` public trỏ ngược về chính `Order` đó, `Order` lại có đúng các món đó: order, items, order, items... Jackson dừng khi chạm giới hạn độ sâu hoặc thread bị `StackOverflowError`. Kiểu nào thì mọi lời gọi `GET /api/admin/orders/{id}` cũng hỏng: lỗi 500, hoặc 200 với JSON bị cắt giữa chừng nếu response buffer đã được flush. Unit test của service vẫn xanh vì nó không serialize gì cả.

Sửa: trả DTO dựng trong transaction, ví dụ `OrderDetailResponse(id, status, total, createdAt, List<OrderItemResponse> items)`, trong đó item không có liên kết ngược về đơn. API contract cũng không đổi theo mỗi lần entity thêm trường. `@JsonIgnore` trên `getOrder()` chỉ che triệu chứng.
