# Bộ câu hỏi phỏng vấn: cờ truy cập `access`

Mỗi câu (`<vi|en>/<chủ đề>/<slug>.md`) ghi trong frontmatter, ngay sau `level:`:

```yaml
access: free   # hoặc: pro
```

Hai bản vi và en của cùng một câu luôn cùng giá trị. Thiếu hoặc gõ sai thì câu được coi là `pro` (đóng cửa khi nghi ngờ).
Cấp độ (`level`) không quyết định truy cập: câu junior vẫn có thể là `pro` và ngược lại.

| Giá trị | Ai đọc được đáp án | Áp dụng thêm |
| --- | --- | --- |
| `free` | mọi tài khoản đã đăng nhập (khách vẫn bị mời đăng nhập như cả mục Phỏng vấn) | không |
| `pro` | chỉ tài khoản Pro và quản trị có quyền; người khác chỉ thấy tên câu, chủ đề và bảng mời Pro | hạn mức số câu pro khác nhau mỗi ngày, watermark, chặn chép, nhật ký xem |

Chủ site đổi được từng câu ở trang quản trị, tab **Nội dung** (cột "Truy cập": Mặc định theo frontmatter / Miễn phí / Pro).
Ghi đè có hiệu lực trong vài giây, không cần build lại (cùng cơ chế với trạng thái ẩn / chỉ thành viên).

## Tiêu chí phân loại

`free`: kiến thức phổ biến, trang đầu Google đã có câu trả lời tốt tương đương.

- Câu hỏi chuẩn sách giáo khoa / blog phỏng vấn: định nghĩa, "X là gì", "X khác Y thế nào", "X hoạt động ra sao" ở mức mọi tutorial đều nói.
- Đáp án chủ yếu là nội dung chuẩn đó; vài dòng mẹo ngắn không làm câu thành `pro`.
- Ví dụ: JDK vs JRE vs JVM, `==` vs `equals`, HashMap hoạt động thế nào, ACID là gì, REST là gì, INNER vs LEFT JOIN, HTTP status code.

`pro`: "bí kíp" của chủ site, không dễ tìm thấy bằng một lần tìm kiếm.

- Câu theo tình huống / sự cố ("production bị…", "khi X xảy ra bạn làm gì"), kinh nghiệm dự án thật.
- Số liệu đo được, playbook gỡ lỗi / tinh chỉnh, phân tích đánh đổi có khuyến nghị.
- Câu hỏi nối tiếp khó, chỗ đa số bài viết nói sai mà đó là giá trị chính của đáp án.
- Đáp án thiết kế hệ thống theo bài toán ("thiết kế X"), câu behavioral / kể chuyện.
- Câu có tiêu đề chuẩn nhưng phần lớn đáp án là playbook hay đánh đổi từ kinh nghiệm: `pro`.

Không chắc thì chọn `pro`. Tỉ lệ mong muốn: khoảng 30–45% câu `free`.

Lần phân loại đầu (26/11/2026): 201 `free` / 246 `pro` trên 447 câu (45%), hai lượt đọc (lượt hai chỉ siết `free` → `pro`).
