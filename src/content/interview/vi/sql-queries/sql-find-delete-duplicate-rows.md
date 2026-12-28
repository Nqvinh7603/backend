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

Tìm bằng `GROUP BY ... HAVING COUNT(*) > 1`. Xoá bằng `ROW_NUMBER()` đánh số trong từng nhóm, bỏ các dòng `rn > 1`. Sau đó thêm `UNIQUE` để database chặn trùng.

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

## 1. Đánh số bằng `ROW_NUMBER` rồi xoá `rn > 1`

`An@x.com` có `id` 7, `an@x.com` có `id` 12. Hai dòng cùng `lower(email)` nên vào một nhóm, `id` 7 nhận số 1 và ở lại, `id` 12 nhận số 2 và bị xoá.

```sql
-- 1. Tìm
SELECT lower(email), COUNT(*) FROM users
WHERE email IS NOT NULL GROUP BY lower(email) HAVING COUNT(*) > 1;
-- 2. Xoá, giữ id nhỏ nhất (PostgreSQL)
DELETE FROM users u
USING (SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY id) AS rn
       FROM users WHERE email IS NOT NULL) d
WHERE u.id = d.id AND d.rn > 1;
-- 3. Chặn về sau
CREATE UNIQUE INDEX CONCURRENTLY uq_users_email ON users (lower(email));
```

Điều kiện `email IS NOT NULL` là bắt buộc. `PARTITION BY` gom mọi NULL vào một nhóm, thiếu nó thì các user chưa có email bị xoá gần hết, chỉ còn một.

## 2. Chuyển đơn hàng sang dòng được giữ trước khi xoá

Đơn của user 12 phải đổi `user_id` thành 7 trước. Nếu không, foreign key chặn lệnh xoá, hoặc `ON DELETE CASCADE` xoá luôn đơn. Trước đó cần thống nhất với bên nghiệp vụ thế nào là trùng, ví dụ khoảng trắng thừa có tính không. Bảng lớn thì xoá vài nghìn dòng mỗi lần và lưu lại các dòng đã xoá để còn đối chiếu.

## 3. Ghi bằng `ON CONFLICT` khi đã có unique index

```sql
INSERT INTO users (email) VALUES (?) ON CONFLICT DO NOTHING;   -- MySQL: ON DUPLICATE KEY UPDATE
```

Code kiểu `SELECT` xem có chưa rồi mới `INSERT` để hở một khoảng giữa hai câu, đủ cho request khác chèn cùng email. Với `ON CONFLICT`, database kiểm tra và ghi trong một lệnh.

## Câu hỏi nối tiếp

- **Vì sao dữ liệu bị trùng từ đầu?** Hai request cùng thấy chưa có rồi cùng chèn, hoặc client retry một request đã thành công.
- **Thêm `UNIQUE` khi còn trùng thì sao?** Lệnh báo lỗi. Với `CONCURRENTLY`, nó còn để lại một index `INVALID` phải `DROP` trước khi chạy lại.
- **Bẫy:** Dọn xong mà không thêm `UNIQUE` thì hai request đồng thời lại tạo ra dòng trùng mới.
