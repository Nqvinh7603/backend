---
title: "Bạn xoá 50 triệu dòng dữ liệu cũ khỏi một bảng production đang chạy như thế nào?"
level: senior
access: pro
order: 260
subtopic: schema-patterns
tags: [data-cleanup, batch, soft-delete, database]
posts: [xoa-du-lieu-cu-an-toan]
related: [distributed-scheduled-jobs-quartz-shedlock, micrometer-metrics-cardinality-alerting, check-then-act-race-get-or-create]
quiz:
  question: "Cần xoá 50 triệu dòng cũ khỏi bảng production đang chạy, bảng chưa partition. Cách nào an toàn?"
  options:
    - "Một câu `DELETE ... WHERE created_at < ...` chạy lúc nửa đêm"
    - "Xoá theo batch nhỏ đi theo index, transaction ngắn, theo dõi replica lag"
    - "Một `DELETE` trong transaction lớn để lỗi thì rollback được"
    - "Tắt binlog/WAL tạm thời để câu `DELETE` lớn chạy nhanh hơn"
  answer: 1
  why: "Một `DELETE` khổng lồ giữ khoá lâu, phình undo/WAL và làm replica trễ nặng; chạy nửa đêm không đổi bản chất đó. Batch nhỏ, ngắn, có nghỉ thì dừng và chạy tiếp được."
---

## Trả lời ngắn

Không chạy một câu `DELETE` lớn: xoá **theo batch nhỏ** đi theo index, mỗi batch một **transaction ngắn**, theo dõi **replication lag**. Có **partition theo thời gian** thì `DROP PARTITION` là tốt nhất.

```mermaid
flowchart TD
  P{"Partition theo<br/>thời gian?"} -->|"có"| D["DROP PARTITION"]
  P -->|"không"| B["Xoá vài nghìn dòng<br/>theo index"]
  B --> L{"Replica lag ổn?"}
  L -->|"ổn"| B
  L -->|"cao"| W["Nghỉ / dừng"]
  W --> B
```

**3 ý phải nói:**

1. Xoá **theo batch nhỏ**, transaction ngắn, đi theo **khoá có index**, có thể `SKIP LOCKED` và archive cùng transaction.
2. Theo dõi **replica lag**, có nghỉ và **công tắc dừng**, chạy tiếp được.
3. Thiết kế **partition theo thời gian** để dọn dẹp chỉ là `DROP PARTITION`.

## 1. Một câu DELETE lớn hại gì?

- **Giữ lock lâu**: chặn traffic ghi vào bảng.
- **Phình undo/WAL**: tốn đĩa, replica trễ.
- **Rollback rất lâu** nếu bị huỷ giữa chừng.

## 2. Một batch an toàn trông thế nào? (PostgreSQL)

```sql
WITH batch AS (
  SELECT id FROM audit_log
  WHERE created_at < now() - interval '180 days'
  ORDER BY id LIMIT 5000
  FOR UPDATE SKIP LOCKED
), moved AS (
  INSERT INTO audit_log_archive SELECT a.* FROM audit_log a JOIN batch b ON a.id = b.id
)
DELETE FROM audit_log a USING batch b WHERE a.id = b.id;   -- archive + xoá, 1 transaction
```

- **Archive và xoá chung transaction**: tách ra thì crash giữa chừng sẽ mất dữ liệu hoặc archive trùng.
- **`SKIP LOCKED`**: bỏ qua dòng đang bị khoá thay vì chờ, nên không chặn traffic và chạy song song được.

## 3. Chọn batch size và vận hành ra sao?

- **Batch size**: bắt đầu 1.000–5.000, giữ mỗi batch dưới khoảng 1 giây; tự giảm khi replica lag vượt ngưỡng.
- **Index**: cần index trên `created_at`.
- **Một node chạy**: ShedLock.
- **Quan sát**: metric số dòng đã xoá, `last_success`, công tắc tắt khẩn cấp qua config.
- **Thử trước**: chạy trên bản sao, dry-run đếm số dòng.

## 4. Sao không soft delete cho xong?

**Soft delete** (`deleted_at`) giữ lịch sử, khôi phục được, nhưng bảng vẫn phình, mọi query phải nhớ lọc. Luật về quyền được xoá dữ liệu cá nhân còn đòi xoá thật. Nên vẫn cần job hard delete cho dữ liệu quá hạn.

## Câu hỏi nối tiếp

- **Phải xoá 90% bảng?** Tạo bảng mới chứa 10% giữ lại rồi đổi tên; ghi đồng thời thì dùng công cụ như `gh-ost` (MySQL) hay `pg_repack` (PostgreSQL).
- **Xoá xong dung lượng có tự về?** PostgreSQL cần `VACUUM` (autovacuum có thể không theo kịp); MySQL có thể cần `OPTIMIZE TABLE`.
- **Còn gì dễ quên?** Foreign key và cascade: xoá cha có thể kéo theo hàng triệu dòng con.
- **Bẫy:** "Xoá theo `OFFSET`." Mỗi batch sau phải quét lại phần đã qua; luôn đi theo khoá (`id > :last`) hoặc điều kiện có index.

::::deep[Đề xuất ở mức thiết kế]
Bảng log, sự kiện, audit nên chia partition theo tháng ngay từ đầu. Khi đó chính sách lưu trữ 180 ngày chỉ là một job drop partition cũ mỗi tháng: không lock dòng, không WAL lớn, không vacuum. Nêu được điều này trong phỏng vấn cho thấy bạn nghĩ tới vận hành chứ không chỉ viết câu SQL.
::::
