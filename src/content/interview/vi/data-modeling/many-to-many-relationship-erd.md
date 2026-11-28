---
title: "Cài đặt quan hệ nhiều-nhiều thế nào? Đọc ký hiệu crow's foot trong ERD ra sao?"
level: junior
access: free
order: 60
tags: [erd, schema-design, relationships]
posts: [database-erd-join-group-by, bai-tap-sql-e-learning]
related: [database-normalization-1nf-2nf-3nf, primary-key-vs-unique-key]
---

## Trả lời ngắn

Quan hệ **N–M** cài bằng **bảng nối** chứa hai foreign key tới hai bảng, thường lấy **cặp FK làm composite primary key**. Trong ký hiệu **crow's foot**, mỗi đầu đường nối có hai ký hiệu: vạch/vòng tròn cho **tối thiểu** (1 hay 0), vạch/chân chim cho **tối đa** (1 hay nhiều).

## 1. Bảng nối viết thế nào?

```sql
CREATE TABLE user_course (
  user_id     bigint NOT NULL REFERENCES users(id),
  course_id   bigint NOT NULL REFERENCES course(id),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  rating      smallint CHECK (rating BETWEEN 1 AND 5),
  PRIMARY KEY (user_id, course_id)
);
CREATE INDEX ON user_course(course_id);   -- cho chiều ngược
```

- **PK `(user_id, course_id)`**: chặn đăng ký trùng, phục vụ "khoá của user X".
- **Index `course_id`**: "học viên của khoá Y" cần nó, vì leftmost prefix.
- Bảng nối mang **thuộc tính của quan hệ**: ngày đăng ký, rating, tiến độ.

## 2. Khi nào bảng nối cần PK riêng?

Khi nó lớn dần thành **thực thể có vòng đời riêng**: cho nó PK surrogate và giữ `UNIQUE(user_id, course_id)`.

## 3. Đọc `TEACHER ||--o{ COURSE` thế nào?

| Đầu | Ký hiệu | Nghĩa |
|---|---|---|
| Phía TEACHER | `\|\|` | Đúng một (tối thiểu 1, tối đa 1) |
| Phía COURSE | `o{` | Không hoặc nhiều |

Mỗi khoá có **đúng một giáo viên**, mỗi giáo viên dạy **0..n khoá**: FK `teacher_id NOT NULL` nằm ở `course`. Ký hiệu Chen dùng hình thoi cho quan hệ và ghi 1/N/M trên đường nối; crow's foot gọn hơn và phổ biến hơn.

## 4. User, teacher, admin có tách ba bảng?

**Thường không.** Một bảng `users` + bảng vai trò `user_role`, vì một người có thể vừa học vừa dạy. Chỉ tách **bảng hồ sơ** (`teacher_profile`) cho thuộc tính đặc thù.

## Tóm tắt

- N–M: bảng nối, PK ghép từ hai FK.
- Thêm index cho FK thứ hai để truy vấn chiều ngược.
- Thuộc tính của quan hệ nằm trong bảng nối.
- Crow's foot: tối thiểu (0/1) và tối đa (1/nhiều) ở mỗi đầu.
- Vai trò người dùng: bảng `user_role`, không tách bảng user.

## Câu hỏi nối tiếp

- **FK đặt ở đâu cho 1–N và 1–1?** 1–N ở phía "nhiều"; 1–1 là FK + `UNIQUE` ở phía phụ thuộc.
- **Xoá user thì bảng nối xử lý sao?** `ON DELETE CASCADE` hợp lý ở bảng nối thuần.
- **Bẫy:** Lưu danh sách id dạng chuỗi trong một cột để tránh bảng nối: mất FK, mất index, vi phạm 1NF.
