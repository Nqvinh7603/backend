Trang quản trị hiện top K trong tối đa 1000 khách có số dư cao nhất.

**Yêu cầu**

In top K theo số dư giảm dần, cùng số dư thì theo mã tăng dần (thứ tự chuỗi), và đếm đủ mọi tài khoản.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là K; mỗi dòng sau là `ID BALANCE`: mã tài khoản (không trùng) và số dư nguyên.
- Đầu ra: tối đa K dòng `hạng. ID BALANCE`, hạng đánh số từ 1; dòng cuối `accounts N`: tổng số tài khoản.

**Giới hạn**

- 1 ≤ K ≤ 100; tối đa 1000 tài khoản; 0 ≤ BALANCE ≤ 10^15.
