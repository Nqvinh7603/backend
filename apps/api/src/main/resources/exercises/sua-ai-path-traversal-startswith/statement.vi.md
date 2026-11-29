API tải file chỉ được trả file nằm trong thư mục gốc. Dòng đầu stdin là thư mục gốc: đường dẫn tuyệt đối dạng Unix, đã chuẩn hoá, không có `/` ở cuối (ví dụ `/srv/app/uploads`). Mỗi dòng sau là đường dẫn người dùng gửi (không có khoảng trắng, dài ≤ 200), tối đa 1000 dòng.

Ghép đường dẫn vào thư mục gốc rồi chuẩn hoá theo chữ (bỏ `.`, xử lý `..`, không đọc hệ thống file). Đường dẫn bắt đầu bằng `/` là tuyệt đối và thay cả thư mục gốc. Nếu kết quả là chính thư mục gốc hoặc nằm bên trong nó, in `ALLOW <đường dẫn đã chuẩn hoá>`; ngược lại in `DENY`.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.
