---
title: "Primary key khác unique key thế nào? Key khác index ra sao?"
level: junior
access: free
order: 30
tags: [keys, constraints, index]
posts: [index-ben-trong-b-tree-clustered-heap, database]
related: [database-constraints-vs-app-validation, clustered-index-vs-heap-table, uuid-vs-auto-increment-primary-key]
---

## Trả lời ngắn

Primary key định danh duy nhất mỗi dòng: mỗi bảng có đúng một, không được NULL. Unique key cũng đảm bảo không trùng nhưng một bảng có thể có nhiều, và cột được phép NULL. Key là ràng buộc logic (luật về dữ liệu), còn index là cấu trúc vật lý để tìm nhanh; database thường hiện thực PK/unique bằng một unique index.

## Giải thích sâu

| | Primary key | Unique key |
|---|---|---|
| Số lượng | 1 mỗi bảng | Nhiều |
| NULL | Không | Được (thường nhiều NULL) |
| Vai trò | Đích của foreign key, định danh dòng | Khoá nghiệp vụ: email, mã đơn |
| InnoDB | Là clustered index, dữ liệu xếp theo PK | Secondary index |

**NULL trong unique index:** theo chuẩn SQL, `NULL` không bằng `NULL`, nên PostgreSQL và MySQL đều cho phép nhiều dòng có `email IS NULL` dù có `UNIQUE(email)`. PostgreSQL 15+ có `UNIQUE NULLS NOT DISTINCT` nếu muốn chỉ một NULL. SQL Server thì ngược lại, chỉ cho một NULL.

**Key vs index:** foreign key là ràng buộc nhưng *không* tự tạo index trong PostgreSQL (MySQL InnoDB thì tự tạo). Ngược lại, bạn có thể tạo index thường không ràng buộc gì. Đừng đồng nhất hai khái niệm.

Thực tế nên dùng **surrogate key** (`bigint` identity hoặc UUIDv7) làm PK, và đặt `UNIQUE` trên **natural key** (email, mã số thuế) để vừa ổn định khi nghiệp vụ đổi, vừa chặn trùng.

```sql
CREATE TABLE users (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE
);
```

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Composite primary key dùng khi nào?" → bảng nối N–N như `(user_id, course_id)`.
- Senior: nhắc PK trong InnoDB quyết định cách lưu dòng, nên PK ngắn và tăng dần.
- Nêu `NULLS NOT DISTINCT` cho thấy bạn theo kịp PostgreSQL mới.
- **Hiểu lầm thường gặp:** foreign key luôn có index sẵn — PostgreSQL không tự tạo, quên index cột FK làm join và xoá dòng cha chậm.
