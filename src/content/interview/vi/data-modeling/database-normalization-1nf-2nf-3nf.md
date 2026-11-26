---
title: "Chuẩn hoá dữ liệu là gì? Phát biểu 1NF, 2NF, 3NF ngắn gọn?"
level: junior
access: free
order: 50
tags: [normalization, schema-design]
posts: [database-phan-2, bai-tap-sql-e-learning]
related: [bcnf-4nf-5nf-normal-forms, when-to-denormalize-sql-schema, many-to-many-relationship-erd]
---

## Trả lời ngắn

Chuẩn hoá là tổ chức bảng sao cho mỗi sự thật chỉ được lưu một lần, để tránh dư thừa và các bất thường khi insert, update, delete. 1NF: mỗi ô một giá trị nguyên tử, không nhóm lặp. 2NF: đạt 1NF và mọi cột không khoá phụ thuộc vào *toàn bộ* khoá. 3NF: đạt 2NF và không có cột không khoá phụ thuộc bắc cầu qua cột không khoá khác.

## Giải thích sâu

Câu thuộc lòng: mọi cột phụ thuộc vào "the key, the whole key, and nothing but the key".

**Vi phạm 1NF:** cột `tags = 'java,sql,kafka'` hoặc nhóm cột `phone1, phone2, phone3`. Hậu quả: không đánh index cho từng tag, `LIKE '%sql%'` khớp nhầm `mysql`, không có FK, thêm số thứ tư phải `ALTER TABLE`. Sửa: bảng con `user_phone(user_id, phone)` hoặc bảng nối `post_tag`.

**Vi phạm 2NF** chỉ xảy ra khi khoá là *composite*. `enrollment(student_id, course_id, course_name, grade)`: `course_name` chỉ phụ thuộc `course_id` → tách sang `course`. Bảng có PK một cột thì không thể vi phạm 2NF (nhưng vẫn có thể vi phạm 3NF).

**Vi phạm 3NF:** `employee(id, dept_id, dept_name)` — `dept_name` phụ thuộc `dept_id`, không phụ thuộc `id`. Đổi tên phòng ban phải sửa hàng nghìn dòng; quên một dòng là dữ liệu mâu thuẫn.

**Đặt thuộc tính đúng chỗ:** rating của học viên cho một course thuộc về quan hệ `user_course`, không thuộc `course`, vì nó phụ thuộc cặp (user, course). Ở `course` chỉ nên có giá trị tổng hợp (điểm trung bình) nếu cần cache.

Dữ liệu lặp giữa các dòng (cùng tên phòng ban xuất hiện nhiều lần) thường là dấu hiệu vi phạm 2NF/3NF, không phải 1NF.

## Mẹo trả lời / Câu hỏi nối tiếp

- Luôn kèm một ví dụ bất thường cụ thể (update anomaly) thay vì chỉ đọc định nghĩa.
- Hỏi tiếp: "Chuẩn hoá có làm chậm không?" → nhiều join hơn khi đọc, nhưng ghi gọn và nhất quán; phi chuẩn hoá có chủ đích khi đo được.
- OLTP thường dừng ở 3NF/BCNF.
- **Hiểu lầm thường gặp:** "PostgreSQL có kiểu mảng nên lưu list trong một cột là đạt 1NF" — được phép về kỹ thuật, nhưng mất FK và phải dùng GIN; chỉ hợp với tag đơn giản.
