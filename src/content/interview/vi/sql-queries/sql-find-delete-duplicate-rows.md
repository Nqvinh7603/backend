---
title: "Tìm và xoá dòng trùng, giữ lại một dòng, rồi chặn trùng về sau thế nào?"
level: mid
access: pro
order: 350
subtopic: window-cte-classics
tags: [sql-interview, data-cleanup, constraints]
posts: [bai-tap-sql-join-group-by]
related: [window-function-vs-group-by, database-constraints-vs-app-validation, add-index-on-large-production-table]
quiz:
  question: "Xoá dòng trùng theo `email`, giữ lại dòng có `id` nhỏ nhất. Cách nào đúng?"
  options:
    - "`SELECT DISTINCT email` rồi ghi đè lại cả bảng"
    - "`GROUP BY email HAVING COUNT(*) > 1` rồi xoá mọi dòng trong các nhóm đó"
    - "`ROW_NUMBER() OVER (PARTITION BY email ORDER BY id)`, xoá dòng có `rn > 1`"
    - "Thêm `UNIQUE(email)`, database sẽ tự xoá các dòng trùng"
  answer: 2
  why: "`ROW_NUMBER` đánh số trong từng nhóm email, dòng `id` nhỏ nhất là 1, nên xoá `rn > 1` giữ đúng một dòng. Xoá cả nhóm từ `HAVING` thì mất luôn dòng cần giữ; thêm `UNIQUE` khi còn trùng thì lỗi chứ không tự dọn."
---

## Trả lời ngắn

**Tìm** bằng `GROUP BY` các cột định nghĩa "trùng" với `HAVING COUNT(*) > 1`. **Xoá** bằng `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY id)`, bỏ các dòng `rn > 1`. Sau đó **thêm `UNIQUE`** để database chặn trùng vĩnh viễn.

```mermaid
flowchart TD
  F["Tìm: GROUP BY<br/>HAVING COUNT(*) > 1"] --> G["Gộp bảng con<br/>về dòng giữ lại"]
  G --> D["Xoá: ROW_NUMBER<br/>bỏ rn > 1"]
  D --> U["Thêm UNIQUE<br/>CONCURRENTLY"]
  U --> A["App ghi bằng<br/>ON CONFLICT"]
```

**3 ý phải nói:**

1. **Tìm** bằng `GROUP BY ... HAVING COUNT(*) > 1`; **xoá** bằng `ROW_NUMBER()` rồi bỏ `rn > 1`.
2. Trên production: **gộp bảng con trước** khi xoá, rồi **thêm `UNIQUE`** bằng `CONCURRENTLY`.
3. Ứng dụng dùng **`ON CONFLICT`**, không check-then-insert.

## 1. Viết ba bước thế nào?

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

MySQL không cho `DELETE` đọc chính bảng đó trong subquery trực tiếp; dùng `DELETE u FROM users u JOIN (...) d ON ...`.

## 2. Làm trên production cần cẩn thận gì?

- **Định nghĩa "trùng" với nghiệp vụ**: hoa thường, khoảng trắng; giữ dòng cũ nhất hay dòng đầy đủ nhất.
- **Gộp bảng con trước**: đơn hàng của user trùng phải chuyển FK về dòng được giữ, rồi mới xoá.
- **Xoá theo lô** vài nghìn dòng mỗi transaction; lưu lại danh sách id bị xoá.
- **Tạo unique sau khi dọn sạch**, dùng `CONCURRENTLY`. Trùng mới lọt vào giữa hai bước thì dọn lại hoặc chặn tạm ở ứng dụng.

## 3. Ứng dụng nên ghi thế nào để không trùng nữa?

Dùng **upsert** thay vì kiểm tra rồi chèn (check-then-insert):

```sql
INSERT INTO users (email) VALUES (?) ON CONFLICT DO NOTHING;   -- PostgreSQL
-- MySQL: INSERT ... ON DUPLICATE KEY UPDATE ...
```

## Câu hỏi nối tiếp

- **Vì sao bị trùng từ đầu?** Race condition khi check-then-insert, hoặc retry không idempotent.
- **Self-join `a.id > b.id` có xoá được không?** Được, nhưng chậm với nhóm lớn.
- **Bẫy:** "Dọn xong là xong." Không có `UNIQUE` thì trùng sẽ quay lại.
