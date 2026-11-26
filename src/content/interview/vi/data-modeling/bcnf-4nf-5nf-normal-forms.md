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

BCNF chặt hơn 3NF: với *mọi* phụ thuộc hàm X → Y không tầm thường, X phải là siêu khoá. 3NF còn cho phép ngoại lệ khi Y là một phần của khoá ứng viên. 4NF loại bỏ phụ thuộc đa trị độc lập trong cùng một bảng; 5NF loại bỏ phụ thuộc kết nối. Thực tế, đạt BCNF là đủ cho hầu hết OLTP, 4NF đáng biết, 5NF hiếm khi gặp.

## Giải thích sâu

**Ví dụ 3NF nhưng không BCNF:** `booking(student, subject, tutor)` với luật "mỗi tutor chỉ dạy một môn" (tutor → subject) và "mỗi học viên học mỗi môn với một tutor" ((student, subject) → tutor). Khoá ứng viên: (student, subject) và (student, tutor). `tutor → subject` có vế trái không phải siêu khoá, nhưng `subject` là thuộc tính khoá nên 3NF vẫn chấp nhận; BCNF thì không. Hậu quả: môn của một tutor bị lặp ở nhiều dòng. Tách thành `tutor_subject(tutor, subject)` và `student_tutor(student, tutor)` — đổi lại, ràng buộc (student, subject) → tutor không còn kiểm tra được bằng một unique đơn giản. Đây là trade-off kinh điển: BCNF không phải lúc nào cũng giữ được mọi phụ thuộc.

**4NF — phụ thuộc đa trị:** `employee_skill_language(emp, skill, language)` khi kỹ năng và ngôn ngữ độc lập với nhau. Nhân viên có 3 kỹ năng, 2 ngôn ngữ → phải lưu 6 dòng tích Descartes; thêm một ngôn ngữ phải thêm 3 dòng. Tách thành `emp_skill` và `emp_language`. Lỗi này hay gặp khi gộp hai quan hệ N–M vào một bảng.

**5NF:** bảng ba bên `(supplier, part, project)` chỉ nên tách thành ba bảng hai bên khi có luật nghiệp vụ "nếu S cung cấp P, P dùng trong J, S phục vụ J thì S cung cấp P cho J". Không có luật đó thì bảng ba bên là đúng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Câu ghi điểm: "Tôi kiểm 4NF bằng cách hỏi: hai cột nhiều-giá-trị này có liên quan nhau không?"
- Senior: nói được trade-off BCNF có thể mất khả năng ràng buộc một phụ thuộc.
- Đừng sa đà lý thuyết; luôn kéo về ví dụ schema thật.
- **Hiểu lầm thường gặp:** "dạng chuẩn càng cao càng tốt" — tách quá mức làm query phức tạp mà không giảm dư thừa thực sự.
