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
    - "Happy path chạy đúng không cho thấy lỗi concurrency, lỗi khi service ngoài hỏng hay mất tương thích ngược."
    - "Nhiều dòng test không có nghĩa là test đúng thứ cần test. Phải xem nó kiểm hành vi và ca lỗi nào."
---

## Trả lời ngắn

Mình tìm lỗi mà test happy path bỏ qua: hai request cùng lúc, dịch vụ ngoài chậm, bảo mật, hiệu năng, tương thích ngược. Format để CI lo.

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

## 1. Lỗi concurrency và các rủi ro test bỏ sót

```java
Product p = repo.findById(id).orElseThrow();
if (p.getStock() >= qty) {
    p.setStock(p.getStock() - qty);
}
```

Test đặt một đơn thì đoạn này chạy đúng. Kho còn 1 mà hai request vào cùng lúc thì cả hai đều đọc ra 1, đều qua được `if`, và shop bán hai món trong khi chỉ có một. Entity không có `@Version`, câu đọc không khoá dòng thì không gì chặn được chuyện đó.

Mấy chỗ khác test cũng hay bỏ sót:

- Gọi API ngoài có timeout không, retry có chạy trùng không.
- Thiếu kiểm quyền, dữ liệu nhạy cảm lọt vào log.
- N+1 query, thiếu index, tải cả bảng vào bộ nhớ.
- Đổi API hay schema làm hỏng client hoặc bản đang chạy.
- Log quá ít để lần ra lỗi.

## 2. Đọc mô tả PR trước khi đọc code

Mô tả và test cho biết PR định làm gì. Hướng thiết kế sai thì dừng lại bàn ngay, vì 20 comment về tên biến cho một PR sắp phải làm lại là phí công cả hai người. Hướng ổn rồi mới đọc từng dòng.

## 3. Viết comment nêu vấn đề, tác động, đề xuất

> Hai request cùng lúc đều thấy còn hàng, shop sẽ bán quá số đang có. Dùng `UPDATE ... SET stock = stock - ? WHERE id = ? AND stock >= ?` được không?

Ghi rõ comment nào chặn merge, comment nào chỉ là NIT (góp ý nhỏ).

## Câu hỏi nối tiếp

- **PR quá lớn để review kỹ?** Đề nghị tách; review lướt PR lớn nguy hiểm hơn chờ thêm một ngày.
- **Khen trong review có cần không?** Có, chỉ ra chỗ làm tốt để team lặp lại.
- **Bẫy:** Kéo code về, bấm thử thấy chạy rồi approve thì đoạn trừ kho ở trên lọt thẳng lên production.
