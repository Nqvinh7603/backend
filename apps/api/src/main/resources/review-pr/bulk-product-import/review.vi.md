**Request changes.** Import chạy ổn với file test 2.000 dòng, nhưng ở mức 100.000 dòng như mô tả nó thành một transaction kéo dài nhiều phút, chi phí tăng theo bình phương, và batch insert mà PR dựa vào thực ra không bật.

**Chặn merge**
- `SupplierImportService.java:26` và `:44`: cả file một transaction, không `flush()`/`clear()`; 100.000 entity được quản lý, auto-flush dirty-check tất cả trước mỗi query, một connection bị giữ nhiều phút.

**Nên sửa**
- `SupplierImportService.java:40`: mỗi dòng một câu `existsBy...`; nạp SKU của nhà cung cấp một lần hoặc dùng `ON CONFLICT DO NOTHING`.
- `SupplierProduct.java:18`: `IDENTITY` tắt JDBC batch, nên `batch_size: 500` (`application.yml:13`) vô tác dụng; đổi sang sequence có pooled allocation.

**Điểm tốt**
- File được đọc theo stream từng dòng, không nạp cả file; SKU trùng trong file được bắt bằng `Set`.
- Unique constraint trên `(supplier_id, sku)` giữ chống trùng ở cả tầng DB.

**Test nên thêm**
- Import file sinh sẵn 100.000 dòng trên Postgres Testcontainers, bật Hibernate statistics: assert số statement xấp xỉ số dòng / 500 và thời gian chạy nằm trong ngưỡng.
