Trước mỗi đợt chi lương cho tới 1000 nhân viên, hệ thống bỏ các tài khoản nằm trong danh sách chặn.

**Yêu cầu**

Chi cho mọi tài khoản không bị chặn, giữ thứ tự ban đầu.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: dòng 1 là `recipients ID ID …` (tài khoản nhận, theo thứ tự chi); dòng 2 là `blocked ID ID …` (có thể chỉ có chữ `blocked`).
- Đầu ra: `pay ID` cho từng tài khoản được chi, theo thứ tự ban đầu, rồi dòng cuối `skipped N`: số tài khoản bị bỏ.

**Giới hạn**

- 1–1000 mã tài khoản nhận.
