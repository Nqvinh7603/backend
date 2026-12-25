---
status: hidden
title: "Bạn xoá 50 triệu dòng dữ liệu cũ khỏi một bảng production đang chạy như thế nào?"
level: senior
access: pro
order: 260
subtopic: schema-patterns
tier: extended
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
  wrong:
    - "Nửa đêm chỉ ít người dùng hơn; câu `DELETE` vẫn giữ khoá lâu, phình WAL/undo và làm replica trễ."
    - "Transaction càng lớn càng giữ khoá lâu và phình undo; nếu lỗi, rollback 50 triệu dòng cũng lâu chẳng kém."
    - "Log này nuôi replica và crash recovery. Tắt đi thì replica lệch dữ liệu, còn `DELETE` vẫn giữ khoá như cũ."
---

## Trả lời ngắn

Không chạy một câu `DELETE` lớn: xoá **theo lô nhỏ** đi theo index, mỗi lô một **transaction ngắn**, theo dõi độ trễ replica. Có **partition theo thời gian** thì `DROP PARTITION` là tốt nhất.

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

1. Xoá theo lô nhỏ, transaction ngắn.
2. Theo dõi replica lag, dừng được.
3. Partition theo thời gian từ đầu.

## 1. Một câu DELETE lớn hại gì?

Giống dọn kho bằng cách đóng cửa cả ngày: dọn xong thật, nhưng không ai lấy được hàng.
- **Giữ khoá lâu**: chặn các lệnh ghi khác.
- **Phình log** (undo/WAL): tốn đĩa, replica trễ nặng.
- Bị huỷ giữa chừng thì **rollback rất lâu**.

## 2. Một lô an toàn trông thế nào?

```sql
-- PostgreSQL
DELETE FROM audit_log WHERE id IN (
  SELECT id FROM audit_log
  WHERE created_at < now() - interval '180 days'
  ORDER BY id LIMIT 5000);

-- MySQL: không cho LIMIT trong subquery của IN, nên đặt ở DELETE
DELETE FROM audit_log
WHERE created_at < now() - INTERVAL 180 DAY
ORDER BY id LIMIT 5000;
```

- Mỗi lô dưới khoảng 1 giây; bắt đầu 1.000–5.000 dòng, tự giảm khi replica trễ.
- Cần index trên `created_at`.
- Có công tắc dừng, chạy tiếp được; cần archive thì archive và xoá **cùng transaction**.

## 3. Partition giúp gì?

Bảng log, audit chia partition theo tháng từ đầu thì giữ 180 ngày chỉ là drop partition cũ mỗi tháng: không khoá dòng, không log lớn, xong trong tích tắc.

## Câu hỏi nối tiếp

- **Phải xoá 90% bảng?** Tạo bảng mới chứa 10% giữ lại rồi đổi tên; đang có ghi thì đồng bộ sang bảng mới (trigger hoặc CDC) cho tới lúc đổi tên. `gh-ost` và `pg_repack` copy mọi dòng nên không lọc giúp được.
- **Xoá xong dung lượng có tự về?** Không. PostgreSQL: `VACUUM` chỉ cho dùng lại chỗ trống, trả đĩa cần `pg_repack` hoặc `VACUUM FULL` (khoá bảng); MySQL cần `OPTIMIZE TABLE`.
- **Bẫy:** "Xoá theo `OFFSET`." Mỗi lô sau phải quét lại phần đã qua; luôn đi theo khoá (`id > :last`) hoặc cột có index.
