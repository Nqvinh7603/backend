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

**Chuẩn hoá** là tổ chức bảng sao cho **mỗi sự thật chỉ lưu một lần**, tránh dư thừa và bất thường khi insert, update, delete. **1NF**: mỗi ô một giá trị nguyên tử, không nhóm lặp. **2NF**: cột không khoá phụ thuộc **toàn bộ** khoá. **3NF**: không phụ thuộc **bắc cầu** qua cột không khoá khác.

## 1. Câu dễ nhớ là gì?

Mọi cột phụ thuộc vào **"the key, the whole key, and nothing but the key"**:

| Dạng | Phần câu | Ý nghĩa |
|---|---|---|
| 1NF | the key | Có khoá, mỗi ô một giá trị |
| 2NF | the whole key | Phụ thuộc cả khoá ghép, không chỉ một phần |
| 3NF | nothing but the key | Không phụ thuộc qua cột khác |

## 2. Vi phạm 1NF trông thế nào?

Cột `tags = 'java,sql,kafka'` hoặc nhóm cột `phone1, phone2, phone3`.

- Không index được từng tag; `LIKE '%sql%'` khớp nhầm `mysql`.
- Không có FK; thêm số thứ tư phải `ALTER TABLE`.

Sửa: bảng con `user_phone(user_id, phone)` hoặc bảng nối `post_tag`.

## 3. Vi phạm 2NF và 3NF?

- **2NF** chỉ xảy ra với **khoá ghép**. `enrollment(student_id, course_id, course_name, grade)`: `course_name` chỉ phụ thuộc `course_id`, tách sang `course`.
- **3NF**: `employee(id, dept_id, dept_name)`: `dept_name` phụ thuộc `dept_id`. Đổi tên phòng phải sửa hàng nghìn dòng; quên một dòng là **dữ liệu mâu thuẫn** (update anomaly).

Bảng có PK một cột không thể vi phạm 2NF, nhưng vẫn có thể vi phạm 3NF.

## 4. Thuộc tính nên đặt ở đâu?

**Rating của học viên cho một khoá** thuộc quan hệ `user_course`, vì nó phụ thuộc cặp (user, course). Ở `course` chỉ nên có giá trị tổng hợp (điểm trung bình) nếu cần cache.

## Tóm tắt

- Mỗi sự thật lưu một lần.
- 1NF: giá trị nguyên tử, không nhóm lặp.
- 2NF: phụ thuộc cả khoá ghép.
- 3NF: không phụ thuộc bắc cầu.
- Dữ liệu lặp giữa các dòng thường là vi phạm 2NF/3NF, không phải 1NF.

## Câu hỏi nối tiếp

- **Chuẩn hoá có làm chậm không?** Đọc nhiều join hơn, nhưng ghi gọn và nhất quán; phi chuẩn hoá có chủ đích khi đo được. OLTP thường dừng ở 3NF/BCNF.
- **Trả lời sao cho ghi điểm?** Luôn kèm một ví dụ bất thường cụ thể thay vì chỉ đọc định nghĩa.
- **Bẫy:** "PostgreSQL có kiểu mảng nên lưu list trong một cột là ổn." Được về kỹ thuật, nhưng mất FK và phải dùng GIN; chỉ hợp với tag đơn giản.
