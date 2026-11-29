Trước khi chi lương hàng loạt, hệ thống bỏ các tài khoản nằm trong danh sách chặn. Stdin có hai dòng:

- `recipients ID ID …`: các tài khoản nhận tiền, theo thứ tự chi (1–1000 mã);
- `blocked ID ID …`: danh sách chặn (có thể chỉ có chữ `blocked`).

In `pay ID` cho từng tài khoản được chi, theo thứ tự ban đầu, rồi dòng cuối `skipped N`: số tài khoản bị bỏ.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.
