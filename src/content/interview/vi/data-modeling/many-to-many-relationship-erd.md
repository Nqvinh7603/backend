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

Quan hệ N–M được cài đặt bằng một bảng nối chứa hai foreign key tới hai bảng, thường lấy cặp FK làm composite primary key. Trong crow's foot, mỗi đầu đường nối có hai ký hiệu: vạch/vòng tròn cho bội số tối thiểu (1 hay 0) và vạch/chân chim cho tối đa (1 hay nhiều).

## Giải thích sâu

```sql
CREATE TABLE user_course (
  user_id     bigint NOT NULL REFERENCES users(id),
  course_id   bigint NOT NULL REFERENCES course(id),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  rating      smallint CHECK (rating BETWEEN 1 AND 5),
  PRIMARY KEY (user_id, course_id)
);
CREATE INDEX ON user_course(course_id);
```

PK `(user_id, course_id)` vừa chặn đăng ký trùng vừa phục vụ truy vấn "khoá của user X". Truy vấn chiều ngược ("học viên của khoá Y") cần thêm index trên `course_id` vì leftmost prefix. Bảng nối thường mang thuộc tính của *quan hệ* (ngày đăng ký, rating, tiến độ); khi nó lớn dần thành một thực thể có vòng đời riêng, có thể cho nó PK surrogate riêng và giữ `UNIQUE(user_id, course_id)`.

**Đọc `TEACHER ||--o{ COURSE`:** đầu phía TEACHER `||` = đúng một (tối thiểu 1, tối đa 1); đầu phía COURSE `o{` = không hoặc nhiều. Nghĩa: mỗi khoá có đúng một giáo viên, mỗi giáo viên dạy 0..n khoá → FK `teacher_id NOT NULL` nằm ở `course`. Ký hiệu Chen dùng hình thoi cho quan hệ và ghi 1/N/M trên đường nối; crow's foot gọn hơn và phổ biến trong công cụ hiện đại.

**User, teacher, admin có tách ba bảng?** Thường không: một bảng `users` + bảng vai trò (`user_role`), vì một người có thể vừa học vừa dạy. Chỉ tách bảng hồ sơ riêng (`teacher_profile`) cho thuộc tính đặc thù.

## Mẹo trả lời / Câu hỏi nối tiếp

- Quan hệ 1–N: FK đặt ở phía "nhiều". Quan hệ 1–1: FK + `UNIQUE` ở phía phụ thuộc.
- Nhắc index cho FK thứ hai của bảng nối là điểm cộng.
- Hỏi tiếp: "Xoá user thì bảng nối xử lý sao?" → `ON DELETE CASCADE` hợp lý ở bảng nối thuần.
- **Hiểu lầm thường gặp:** lưu danh sách id dạng chuỗi trong một cột để tránh bảng nối — mất FK, mất index, vi phạm 1NF.
