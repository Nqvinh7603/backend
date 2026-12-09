Mọi lỗi giờ trả về cùng một dạng JSON `ApiError`, frontend không còn phải xử lý trang lỗi HTML mặc định.

**Thay đổi**
- Thêm handler cho `InsufficientStockException`, trả 409 với mã `INSUFFICIENT_STOCK`.
- Thêm handler dự phòng cho `Exception`: lỗi chưa có handler riêng nào cũng thành JSON với mã `INTERNAL_ERROR`, kèm stack trace để debug nhanh hơn.
- `ApiError` có thêm trường `trace`, bỏ khỏi JSON khi null nên response cũ không đổi.

**Kiểm thử**
- Gọi sản phẩm không tồn tại: 404 `PRODUCT_NOT_FOUND`. Đặt quá số tồn kho: 409 `INSUFFICIENT_STOCK`.
- Ném `RuntimeException` trong controller test: nhận 500 dạng JSON có `trace`.
