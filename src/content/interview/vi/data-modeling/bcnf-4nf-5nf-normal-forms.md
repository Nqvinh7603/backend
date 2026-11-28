---
title: "3NF khác BCNF thế nào? 4NF và 5NF có ý nghĩa thực tế gì?"
level: mid
access: free
order: 70
tags: [normalization, schema-design]
posts: [database-phan-2]
related: [database-normalization-1nf-2nf-3nf, when-to-denormalize-sql-schema]
---

## Trả lời ngắn

**BCNF** chặt hơn 3NF: với **mọi** phụ thuộc hàm X → Y không tầm thường, X phải là **siêu khoá**. 3NF còn cho ngoại lệ khi Y thuộc một khoá ứng viên. **4NF** bỏ **phụ thuộc đa trị độc lập** trong cùng bảng; **5NF** bỏ phụ thuộc kết nối. Thực tế BCNF là đủ cho hầu hết OLTP, 4NF đáng biết, 5NF hiếm gặp.

## 1. Bảng nào đạt 3NF mà chưa BCNF?

`booking(student, subject, tutor)` với hai luật:

- Mỗi tutor chỉ dạy một môn: `tutor → subject`.
- Mỗi học viên học mỗi môn với một tutor: `(student, subject) → tutor`.

Khoá ứng viên: `(student, subject)` và `(student, tutor)`. `tutor` không phải siêu khoá, nhưng `subject` là thuộc tính khoá nên **3NF chấp nhận, BCNF thì không**. Hậu quả: môn của một tutor **lặp ở nhiều dòng**.

## 2. Tách ra có mất gì không?

```text
tutor_subject(tutor, subject)
student_tutor(student, tutor)
```

Hết lặp, nhưng luật `(student, subject) → tutor` **không còn kiểm được bằng một unique đơn giản**. Đây là đánh đổi kinh điển: BCNF không phải lúc nào cũng giữ được mọi phụ thuộc.

## 3. 4NF sửa lỗi gì?

`employee_skill_language(emp, skill, language)` khi kỹ năng và ngôn ngữ **độc lập nhau**:

- 3 kỹ năng × 2 ngôn ngữ = **6 dòng tích Descartes**.
- Thêm một ngôn ngữ phải thêm 3 dòng.

Tách thành `emp_skill` và `emp_language`. Lỗi này hay gặp khi **gộp hai quan hệ N–M vào một bảng**.

## 4. Khi nào cần 5NF?

Bảng ba bên `(supplier, part, project)` chỉ nên tách thành ba bảng hai bên khi có luật: "S cung cấp P, P dùng trong J, S phục vụ J **thì** S cung cấp P cho J". Không có luật đó thì bảng ba bên là đúng.

## Tóm tắt

- BCNF: mọi vế trái phụ thuộc hàm là siêu khoá.
- 3NF mà chưa BCNF: phụ thuộc vào thuộc tính khoá gây lặp.
- Tách BCNF có thể mất khả năng ràng buộc một phụ thuộc.
- 4NF: tách hai cột nhiều giá trị độc lập.
- 5NF: chỉ tách bảng ba bên khi có luật nghiệp vụ tương ứng.

## Câu hỏi nối tiếp

- **Kiểm 4NF nhanh thế nào?** Hỏi: hai cột nhiều giá trị này có liên quan nhau không? Không liên quan thì tách.
- **Có nên đi sâu lý thuyết khi phỏng vấn?** Không; luôn kéo về ví dụ schema thật.
- **Bẫy:** "Dạng chuẩn càng cao càng tốt." Tách quá mức làm truy vấn phức tạp mà không giảm dư thừa thật.
