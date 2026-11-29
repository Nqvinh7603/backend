CI có các bản build đánh số 1 đến N. Từ một bản B nào đó trở đi, mọi bản đều lỗi; trước B thì đều tốt. Kiểm một bản build tốn một lần chạy test dài, nên mỗi lần tìm chỉ được kiểm tối đa 40 lần (`isBad`).

Mỗi dòng stdin là `N B` (1 ≤ B ≤ N ≤ 2^31 − 1), tối đa 100 dòng. Harness dùng B để trả lời `isBad`; code của bạn không được đọc B. Với mỗi dòng in `first bad X`, X là bản lỗi đầu tiên tìm được.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Chỉ cần sửa `firstBad`; harness (`BuildChecker`, `main`) giữ nguyên.
