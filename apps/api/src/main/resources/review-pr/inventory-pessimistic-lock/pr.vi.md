Sửa lỗi bán vượt tồn kho trong đợt flash sale vừa rồi: hai checkout cùng đọc `available = 1` của một SKU và cùng giữ hàng. Giờ checkout lock các dòng stock nó đụng tới và authorize thanh toán trong cùng transaction, nên một giỏ hàng hoặc được giữ đủ và thanh toán, hoặc không bị đụng tới.

**Thay đổi**
- `StockRepository.findBySkuForUpdate`: truy vấn `PESSIMISTIC_WRITE` (`SELECT ... FOR UPDATE`).
- `CheckoutService.checkout`: lock và giữ hàng cho từng dòng trong giỏ, authorize thanh toán, lưu đơn; thẻ bị từ chối hay SKU không tồn tại thì rollback toàn bộ.
- Xung đột lock được retry tối đa 3 lần trước khi báo lỗi.
- `CheckoutRequest`: validate số dòng trong giỏ, số lượng và payment token.

**Kiểm thử**
- 50 checkout song song cho một SKU còn 10 cái: đúng 10 đơn, 40 `OutOfStockException`, tồn kho không bao giờ âm.
- Thẻ bị từ chối: tồn kho giữ nguyên sau rollback.
