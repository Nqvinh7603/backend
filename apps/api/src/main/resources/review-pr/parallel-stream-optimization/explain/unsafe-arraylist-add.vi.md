# Nhiều thread song song cùng add vào một ArrayList thường

`forEach` trên parallel stream gọi `rows.add(...)` từ nhiều thread cùng lúc, mà `ArrayList.add` không thread-safe: hai thread đọc cùng một `size`, ghi vào cùng một ô, một dòng biến mất. Cấp sẵn kích thước chỉ tránh được resize, không làm `add` an toàn. Với 5.000 hoá đơn, CSV có thể ra 4.990 dòng, tổng tiền thiếu mà không có exception nào, và các dòng không còn theo thứ tự số hoá đơn. Test 300 hoá đơn có thể qua nhờ may mắn.

Sửa: để stream tự gom kết quả, vừa thread-safe vừa giữ thứ tự kể cả khi chạy song song: `invoices.stream().map(this::toRow).toList()` (dùng `parallelStream()` cũng ra đúng list đó). Không bao giờ sửa state dùng chung trong `forEach` của parallel stream.
