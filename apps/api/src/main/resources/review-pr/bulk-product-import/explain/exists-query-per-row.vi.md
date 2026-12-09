# Mỗi dòng CSV một câu SELECT để kiểm trùng

`existsBySupplierIdAndSku` chạy một lần cho mỗi dòng: 100.000 dòng là thêm 100.000 round trip tới Postgres, chưa tính insert. Mỗi round trip 0,5 ms thì gần một phút chỉ để kiểm trùng, và tăng tuyến tính theo file. Đây chính là N+1, chỉ khác là lặp theo file thay vì theo collection.

Sửa: nạp SKU đã có của nhà cung cấp một lần (`select sku from supplier_product where supplier_id = ?`) vào `Set<String>` rồi kiểm trong bộ nhớ; catalogue quá lớn thì query theo chunk với `sku in (...)`. Hoặc để DB quyết: `INSERT ... ON CONFLICT (supplier_id, sku) DO NOTHING`, dựa vào unique constraint bảng đã có.
