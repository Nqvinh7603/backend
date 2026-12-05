Cửa hàng ở Việt Nam chốt doanh thu theo ngày giờ Việt Nam (`Asia/Ho_Chi_Minh`, UTC+7), khoảng 1000 giao dịch mỗi kỳ.

**Yêu cầu**

Gom doanh thu theo ngày giờ Việt Nam.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng là `INSTANT AMOUNT`; `INSTANT` là thời điểm ISO-8601 theo UTC (ví dụ `2026-03-01T09:15:00Z`).
- Đầu ra: mỗi ngày có giao dịch một dòng `YYYY-MM-DD total=T count=C`, ngày tăng dần.

**Giới hạn**

- Tối đa 1000 dòng; AMOUNT nguyên, 1 ≤ AMOUNT ≤ 10^9.
