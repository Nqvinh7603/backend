---
title: "Khi review một PR backend, bạn nhìn vào những gì ngoài việc code chạy đúng?"
level: mid
access: pro
order: 330
subtopic: code-review
tags: [code-review, quality]
posts: [code-review-hieu-qua, code-review-bat-dong-va-review-mau]
related: [code-review-purpose-pr-preparation, giving-critical-feedback-engineer, handling-technical-disagreement]
quiz:
  question: "Review một PR backend lớn, bạn bắt đầu đọc từ đâu?"
  options:
    - "Ý định và thiết kế trước, chi tiết sau"
    - "Tên biến và format từng dòng trước"
    - "Chạy happy path; chạy đúng là approve"
    - "Số dòng test, càng nhiều càng tốt"
  answer: 0
  why: "Đọc thiết kế trước để không viết 20 comment về tên biến cho một PR sai hướng. Happy path chạy đúng không bắt được concurrency, lỗi ngoài hay tương thích ngược."
  wrong:
    - "Nếu PR sai hướng thì mọi comment về tên biến đều phí công. Format nên để CI kiểm."
    - "Happy path chạy đúng không cho thấy lỗi concurrency, lỗi khi service ngoài hỏng hay vỡ tương thích ngược."
    - "Nhiều dòng test không có nghĩa là test đúng thứ cần test. Phải xem nó kiểm hành vi và ca lỗi nào."
---

## Trả lời ngắn

Mình tìm thứ **test happy path không bắt được**: chạy đồng thời, lỗi khi dịch vụ ngoài chậm, bảo mật, hiệu năng, **tương thích ngược**. Đọc **thiết kế trước, chi tiết sau**; format để CI lo.

```mermaid
flowchart TD
  I["Đọc mô tả, test: ý định"] --> D{"Hướng thiết kế đúng?"}
  D -->|"Không"| T["Bàn lại hướng trước"]
  D -->|"Có"| R["Soi rủi ro test bỏ sót"]
  R --> C["Comment: vấn đề, tác động, đề xuất"]
```

**3 ý phải nói:**

1. Thiết kế trước, chi tiết sau.
2. Soi rủi ro test bỏ sót.
3. Comment kèm tác động.

## 1. Đọc theo thứ tự nào?

Giống duyệt bản vẽ nhà: xem móng trước, màu sơn sau; đừng viết 20 comment tên biến cho một PR sai hướng.
1. Mô tả và test: PR muốn làm gì?
2. Hướng thiết kế có hợp không? Sai thì bàn lại trước.
3. Rồi mới đến chi tiết.

## 2. Soi những rủi ro nào?

- **Đồng thời**: hai request cùng lúc có ghi đè nhau? Kiểm rồi mới ghi có kẽ hở?
- **Lỗi ngoài**: gọi API khác có timeout, retry, idempotent không?
- **Bảo mật**: kiểm quyền, dữ liệu nhạy cảm trong log.
- **Hiệu năng**: N+1 query, thiếu index, tải cả bảng vào bộ nhớ.
- **Tương thích ngược**: đổi API, schema có làm hỏng client hoặc bản đang chạy?
- **Vận hành**: đủ log để debug lúc 3 giờ sáng?

## 3. Viết comment thế nào?

**Vấn đề, tác động, đề xuất**: "Hai request cùng lúc có thể trừ kho hai lần (tác động: bán quá số hàng). Dùng `UPDATE ... WHERE stock >= ?` được không?" Ghi rõ comment nào chặn merge, comment nào là NIT.

## Câu hỏi nối tiếp

- **PR quá lớn để review kỹ?** Đề nghị tách; review lướt PR lớn nguy hiểm hơn chờ thêm một ngày.
- **Khen trong review có cần không?** Có, chỉ ra chỗ làm tốt để team lặp lại.
- **Bẫy:** chạy happy path thấy đúng là approve; lỗi thật nằm ở đồng thời, lỗi ngoài và tương thích ngược.
