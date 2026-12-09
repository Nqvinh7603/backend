**Request changes**: index được thêm không khớp với truy vấn, nên trên bảng 50 triệu dòng trang tìm kiếm sẽ chậm hàng giây tới hàng chục giây, và API không có giới hạn nào cho tải bất thường.

**Chặn merge**
- `V23__order_search_indexes.sql:4-5`: index một cột trên `status` và `created_at`; truy vấn cần `(merchant_id, status, created_at DESC)`, nếu không sẽ quét ngược cả bảng hoặc sort hàng trăm nghìn dòng.

**Nên sửa**
- `CustomerOrderRepository.java:18`: `lower(email) like '%q%'` không dùng được index, tìm email hiếm là đọc hết đơn của merchant.
- `CustomerOrderRepository.java:20`: `Page` chạy `count(*)` mỗi trang, `page` không giới hạn nên `OFFSET` sâu tuỳ ý.
- `MerchantOrderController.java:40, :45`: `size` không có `@Max`; `size=1000000` kéo cả trăm nghìn dòng lên heap, `size=0` ra 500.

**Điểm tốt**
- Projection `OrderSummary` thay vì load entity, merchant id lấy từ phiên, và index build `CONCURRENTLY`.

**Test nên thêm**
- Chạy `EXPLAIN (ANALYZE, BUFFERS)` trên bản sao dữ liệu cỡ production, với cả merchant nhỏ lẫn merchant lớn: phải là Index Scan trên composite index, không có Sort.
- `size=1000` nhận 400.
