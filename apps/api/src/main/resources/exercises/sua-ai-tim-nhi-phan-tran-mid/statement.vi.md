CI có tới 2 tỷ bản build đánh số 1 đến N; từ bản B trở đi mọi bản đều lỗi, trước B đều tốt.

**Yêu cầu**

Tìm B bằng `isBad`, mỗi lần tìm kiểm tối đa 40 bản build. Code không được đọc B; harness dùng B để trả lời `isBad`.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra. Chỉ sửa `firstBad`; harness (`BuildChecker`, `main`) giữ nguyên.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng là `N B`.
- Đầu ra: mỗi dòng in `first bad X`, X là bản lỗi đầu tiên tìm được.

**Giới hạn**

- 1 ≤ B ≤ N ≤ 2^31 − 1; tối đa 100 dòng.
