API trả danh sách theo trang. Mỗi dòng stdin là một yêu cầu `total size page`: tổng số bản ghi (0 ≤ total ≤ 2·10^9), số bản ghi một trang (1 ≤ size ≤ 1000) và trang cần lấy (đánh số từ 1, có thể nằm ngoài khoảng).

Với mỗi yêu cầu, in `page P/N items A-B` (bản ghi thứ A tới B, đánh số từ 1), hoặc `page P/N empty` khi trang không có bản ghi nào. N là tổng số trang.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.
