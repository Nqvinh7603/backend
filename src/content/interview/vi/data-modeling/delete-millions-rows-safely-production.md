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
  why: "Một `DELETE` khổng lồ giữ khoá lâu, sinh nhiều undo/WAL và làm replica trễ nặng; chạy nửa đêm không đổi bản chất đó. Batch nhỏ, ngắn, có nghỉ thì dừng và chạy tiếp được."
  wrong:
    - "Nửa đêm chỉ ít người dùng hơn; câu `DELETE` vẫn giữ khoá lâu, sinh nhiều WAL/undo và làm replica trễ."
    - "Transaction càng lớn càng giữ khoá lâu và sinh nhiều undo; nếu lỗi, rollback 50 triệu dòng cũng lâu chẳng kém."
    - "Log này nuôi replica và crash recovery. Tắt đi thì replica lệch dữ liệu, còn `DELETE` vẫn giữ khoá như cũ."
---

## Trả lời ngắn

Xoá theo lô nhỏ đi theo index, mỗi lô một transaction ngắn, theo dõi replica lag. Bảng đã partition theo thời gian thì `DROP PARTITION`.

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

## 1. Một câu DELETE lớn giữ khoá và làm replica trễ

`DELETE FROM audit_log WHERE created_at < ...` chạm 50 triệu dòng trong một transaction. Dòng đã xoá bị khoá tới lúc commit, lệnh ghi khác vào đó phải chờ. Undo và WAL phình theo, tốn đĩa và làm replica trễ nặng. Huỷ giữa chừng trên MySQL thì rollback rất lâu. Chạy lúc nửa đêm chỉ giảm số người bị ảnh hưởng.

## 2. Mỗi lô DELETE 5.000 dòng trong một transaction

50 triệu dòng chia lô 5.000 là 10.000 lô. Mỗi lô commit xong là nhả khoá:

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

Giữ mỗi lô dưới khoảng 1 giây. Bắt đầu với 1.000–5.000 dòng, replica trễ thì giảm cỡ lô hoặc nghỉ. Cột `created_at` cần có index.

Job phải có công tắc dừng và chạy tiếp được từ chỗ dở. Cần lưu trữ thì chép sang bảng archive và xoá trong cùng transaction.

## 3. DROP PARTITION thay cho xoá từng dòng

Bảng log chia partition theo tháng thì muốn giữ 180 ngày chỉ cần drop partition đã quá hạn mỗi tháng. DB bỏ nguyên phần dữ liệu đó nên gần như không sinh log và xong rất nhanh.

## Câu hỏi nối tiếp

- **Phải xoá 90% bảng thì sao?** Tạo bảng mới chứa 10% giữ lại, đồng bộ các lệnh ghi mới bằng trigger hoặc CDC, rồi đổi tên. `gh-ost` và `pg_repack` chép mọi dòng nên không lọc giúp được.
- **Xoá xong đĩa có trống ra không?** Không. PostgreSQL `VACUUM` chỉ cho dùng lại chỗ trống; trả đĩa cần `pg_repack` hoặc `VACUUM FULL` (khoá bảng). MySQL cần `OPTIMIZE TABLE`.
- **Bẫy:** Chia lô bằng `OFFSET` thì lô sau phải quét lại phần đã qua. Đi theo khoá (`id > :last`) hoặc cột có index.
