---
title: "Tìm và xoá dòng trùng, giữ lại một dòng, rồi chặn trùng về sau thế nào?"
level: mid
access: pro
order: 190
tags: [sql-interview, data-cleanup, constraints]
posts: [bai-tap-sql-join-group-by]
related: [window-function-vs-group-by, database-constraints-vs-app-validation, add-index-on-large-production-table]
---

## Trả lời ngắn

Tìm bằng `GROUP BY` các cột định nghĩa "trùng" với `HAVING COUNT(*) > 1`. Xoá bằng `ROW_NUMBER() OVER (PARTITION BY các_cột ORDER BY id)` rồi xoá các dòng có `rn > 1`, giữ dòng cũ nhất. Sau đó thêm `UNIQUE` constraint để database chặn trùng vĩnh viễn, và xử lý lỗi vi phạm ở ứng dụng.

## Giải thích sâu

```sql
-- 1. Tìm
SELECT email, COUNT(*) FROM users GROUP BY email HAVING COUNT(*) > 1;

-- 2. Xoá, giữ id nhỏ nhất (PostgreSQL)
DELETE FROM users u
USING (SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY id) AS rn
       FROM users) d
WHERE u.id = d.id AND d.rn > 1;

-- 3. Chặn về sau
CREATE UNIQUE INDEX CONCURRENTLY uq_users_email ON users (lower(email));
```

MySQL không cho `DELETE` tham chiếu chính bảng đó trong subquery trực tiếp; dùng `DELETE u FROM users u JOIN (...) d ON ...` với bảng dẫn xuất.

**Trên production:**

- Định nghĩa "trùng" với nghiệp vụ trước: phân biệt hoa thường, khoảng trắng, giữ dòng cũ nhất hay dòng có dữ liệu đầy đủ nhất.
- Dòng trùng có thể có bảng con tham chiếu (đơn hàng của user trùng): phải *gộp* — chuyển FK của bảng con về dòng được giữ — rồi mới xoá.
- Bảng lớn: xoá theo lô vài nghìn dòng mỗi transaction, backup danh sách id bị xoá.
- Tạo unique index **sau** khi dọn sạch, nếu không lệnh sẽ thất bại; dùng `CONCURRENTLY` để không khoá ghi. Trong khoảng giữa dọn và tạo index, trùng mới có thể lọt vào — chạy lại bước dọn hoặc chặn tạm ở ứng dụng.
- Ở ứng dụng, dùng `INSERT ... ON CONFLICT DO NOTHING/UPDATE` (MySQL: `ON DUPLICATE KEY UPDATE`) thay vì check-then-insert.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Vì sao bị trùng ngay từ đầu?" → race condition check-then-insert, retry không idempotent.
- Nhắc việc gộp bảng con trước khi xoá là ý senior.
- Cách self-join `a.id > b.id` cũng xoá được nhưng chậm với nhóm lớn.
- **Hiểu lầm thường gặp:** dọn xong là xong — không có `UNIQUE` constraint thì trùng sẽ quay lại.
