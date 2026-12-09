**Request changes**: khi có request đồng thời, kho vẫn bị bán vượt: `synchronized` nhả lock trước khi commit, còn kiểu đọc rồi trừ trong Java làm mất update.

**Chặn merge**
- `InventoryService.java:30-35`: đọc stock, kiểm tra, rồi `setStock(stock - quantity)`; hai transaction cùng đọc 1, cùng ghi 0, bán ra hai sản phẩm (lost update).
- `InventoryService.java:28`: `synchronized` kết thúc trước khi proxy commit và chỉ khoá trong một JVM; nó còn bắt mọi lần đặt hàng xếp hàng sau một lock duy nhất.

**Nên sửa**
- `OutOfStockException.java:3`: là checked exception nên `@Transactional` vẫn commit; đơn ba dòng hết hàng ở dòng cuối thì hai dòng đầu vẫn bị trừ kho.

**Điểm tốt**
- `OrderLine` kiểm tra số lượng dương ngay trong compact constructor, và `availableStock` đánh dấu `readOnly`.

**Test nên thêm**
- Test đồng thời: stock 1, hai thread (dùng `CountDownLatch`) cùng đặt 1; đúng một request thành công, stock còn 0. Chạy cả khi bỏ `synchronized` để mô phỏng hai instance.
- Đơn ba dòng, dòng cuối hết hàng: stock của cả ba sản phẩm không đổi.
