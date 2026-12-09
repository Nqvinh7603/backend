Nhà cung cấp gửi danh mục sản phẩm dạng CSV, tới 100.000 dòng mỗi file. PR này thêm service import file vào bảng `supplier_product` (đã tạo ở migration V57); màn hình upload của admin sẽ gọi nó ở PR sau.

**Thay đổi**
- Entity `SupplierProduct` và `SupplierProductRepository` cho bảng mới.
- `SupplierImportService` đọc file theo stream, không nạp cả file vào bộ nhớ. SKU đã có trong DB hoặc trùng trong file thì bỏ qua và đếm vào `skipped`.
- Cả file chạy trong một transaction: lỗi giữa chừng thì không để lại dữ liệu dở dang.
- Bật JDBC batch (`batch_size: 500`, `order_inserts`) để insert nhanh.

**Kiểm thử**
- File 2.000 dòng trên máy local: import xong trong 3 giây, số dòng trong DB khớp.
- File có SKU trùng: dòng trùng được tính vào `skipped`, không lỗi unique constraint.
