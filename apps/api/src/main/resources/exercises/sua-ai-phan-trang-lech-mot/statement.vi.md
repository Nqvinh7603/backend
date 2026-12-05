API trả danh sách theo trang, có bảng lên tới 2 tỷ bản ghi.

**Yêu cầu**

Tính tổng số trang và khoảng bản ghi của trang được hỏi.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng là `total size page`: tổng số bản ghi, số bản ghi một trang, trang cần lấy (đánh số từ 1, có thể nằm ngoài khoảng).
- Đầu ra: `page P/N items A-B` (bản ghi thứ A tới B, đánh số từ 1), hoặc `page P/N empty` khi trang không có bản ghi. N là tổng số trang.

**Giới hạn**

- 0 ≤ total ≤ 2·10^9; 1 ≤ size ≤ 1000.
