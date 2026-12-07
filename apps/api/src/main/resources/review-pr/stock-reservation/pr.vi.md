Trừ tồn kho cho từng dòng của đơn ngay lúc đặt, để không bán quá số hàng đang có.

**Thay đổi**
- `InventoryService.reserve(lines)`: kiểm tồn từng sản phẩm, đủ thì trừ, thiếu thì ném `OutOfStockException` để controller trả 409.
- Method có `synchronized` nên hai request đặt cùng lúc không bán lố.
- `OrderLine` kiểm số lượng phải dương.

**Kiểm thử**
- Unit test: tồn 5, đặt 3 còn 2; đặt 6 ném `OutOfStockException`.
