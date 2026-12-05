API tải file phục vụ hàng nghìn request mỗi ngày và chỉ được trả file nằm trong thư mục gốc.

**Yêu cầu**

Ghép đường dẫn người dùng vào thư mục gốc rồi chuẩn hoá theo chữ (bỏ `.`, xử lý `..`, không đọc hệ thống file). Đường dẫn bắt đầu bằng `/` là tuyệt đối và thay cả thư mục gốc.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là thư mục gốc, đường dẫn Unix tuyệt đối đã chuẩn hoá, không có `/` ở cuối (ví dụ `/srv/app/uploads`); mỗi dòng sau là một đường dẫn người dùng gửi.
- Đầu ra: kết quả là chính thư mục gốc hoặc nằm bên trong nó thì in `ALLOW <đường dẫn đã chuẩn hoá>`, ngược lại in `DENY`.

**Giới hạn**

- Tối đa 1000 đường dẫn, mỗi đường dẫn dài ≤ 200, không có khoảng trắng.
