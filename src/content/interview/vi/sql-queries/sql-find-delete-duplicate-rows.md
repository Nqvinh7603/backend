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
  wrong:
    - "`DISTINCT email` chỉ trả về cột email, mất `id` và các cột khác, nên không biết giữ dòng nào."
    - "Câu `HAVING` chỉ tìm ra email bị trùng. Xoá mọi dòng trong nhóm thì mất luôn dòng `id` nhỏ nhất cần giữ."
    - "Còn dữ liệu trùng thì lệnh thêm `UNIQUE` báo lỗi và dừng. Database không tự xoá dòng nào."
---

## Trả lời ngắn

**Tìm** bằng `GROUP BY ... HAVING COUNT(*) > 1`. **Xoá** bằng `ROW_NUMBER()` đánh số trong từng nhóm, bỏ các dòng `rn > 1`. Rồi **thêm `UNIQUE`** để database chặn trùng về sau.

```mermaid
flowchart TD
  F["Tìm: GROUP BY<br/>HAVING COUNT(*) > 1"] --> G["Gộp bảng con<br/>về dòng giữ lại"]
  G --> D["Xoá: ROW_NUMBER<br/>bỏ rn > 1"]
  D --> U["Thêm UNIQUE<br/>CONCURRENTLY"]
  U --> A["App ghi bằng<br/>ON CONFLICT"]
```


**3 ý phải nói:**

1. Tìm bằng `HAVING`, xoá bằng `ROW_NUMBER`.
2. Gộp bảng con trước khi xoá.
3. Thêm `UNIQUE`, ghi bằng `ON CONFLICT`.

## 1. Viết ba bước thế nào?

Giống dọn danh bạ điện thoại: tìm các tên bị lưu nhiều lần, giữ bản cũ nhất, rồi bật chế độ cảnh báo khi lưu trùng.

```sql
-- 1. Tìm
SELECT lower(email), COUNT(*) FROM users GROUP BY lower(email) HAVING COUNT(*) > 1;
-- 2. Xoá, giữ id nhỏ nhất (PostgreSQL)
DELETE FROM users u
USING (SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY id) AS rn
       FROM users) d
WHERE u.id = d.id AND d.rn > 1;
-- 3. Chặn về sau
CREATE UNIQUE INDEX CONCURRENTLY uq_users_email ON users (lower(email));
```

## 2. Làm trên production cần cẩn thận gì?

- **Thống nhất nghĩa "trùng"**: có phân biệt hoa thường, khoảng trắng không.
- **Gộp bảng con trước**: đơn của user bị xoá phải chuyển về dòng được giữ.
- **Xoá theo lô** vài nghìn dòng mỗi lần, lưu lại danh sách id đã xoá.

## 3. Ứng dụng ghi thế nào để không trùng nữa?

Dùng **upsert** thay vì kiểm tra rồi mới chèn:

```sql
INSERT INTO users (email) VALUES (?) ON CONFLICT DO NOTHING;   -- MySQL: ON DUPLICATE KEY UPDATE
```

## Câu hỏi nối tiếp

- **Vì sao bị trùng từ đầu?** Hai request cùng kiểm tra "chưa có" rồi cùng chèn, hoặc retry không an toàn.
- **Thêm `UNIQUE` khi còn trùng thì sao?** Lệnh lỗi, không tự dọn; phải dọn trước.
- **Bẫy:** "Dọn xong là xong." Không có `UNIQUE` thì trùng sẽ quay lại.
