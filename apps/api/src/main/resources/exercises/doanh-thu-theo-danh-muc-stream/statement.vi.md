Báo cáo cuối ngày cộng doanh thu của 2.000 dòng đơn hàng theo danh mục.

**Yêu cầu**

Viết `revenueByCategory`: chỉ tính đơn `PAID`, gom theo danh mục, cộng tiền rồi sắp thứ tự. Phần đọc và in đã có sẵn.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng một đơn `ORDER_ID CATEGORY STATUS AMOUNT`. STATUS là `PAID`, `CANCELLED` hoặc `REFUNDED`.
- Đầu ra: mỗi danh mục một dòng `CATEGORY TOTAL`, tổng lớn đứng trước; tổng bằng nhau thì theo tên danh mục tăng dần.
- Danh mục không có đơn `PAID` nào thì không in. Không có đơn `PAID` nào thì in `empty`.

**Giới hạn**

- Tối đa 2.000 dòng, có thể không có dòng nào; 1 ≤ AMOUNT ≤ 1.000.000.000 (đồng).
