---
status: hidden
title: "Primary chết thì failover thế nào cho đúng, và vì sao replica không thay được backup + PITR?"
level: senior
access: pro
order: 530
subtopic: replication-ha
tier: extended
tags: [failover, backup, pitr, replication]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [primary-replica-replication-lag, read-your-writes-replica-routing-spring, acid-vs-base-cap-database]
quiz:
  question: "Lúc 10:00 có người chạy nhầm `DELETE FROM orders` không có `WHERE`. Có 2 replica đồng bộ tốt. Khôi phục thế nào?"
  options:
    - "Promote một replica lên primary, vì replica vẫn còn dữ liệu"
    - "Lấy dữ liệu từ replica chậm nhất, vì replica luôn trễ vài giờ"
    - "Restore bản backup full rồi phát lại log tới ngay trước 10:00 (PITR)"
    - "Rollback transaction đó trên primary dù nó đã commit"
  answer: 2
  why: "Replica chép cả lệnh `DELETE` nhầm trong vài mili giây nên không cứu được. Chỉ backup full + log liên tục mới khôi phục được tới đúng thời điểm trước sự cố."
  wrong:
    - "Replica đã phát lại lệnh `DELETE` gần như ngay lập tức, nên dữ liệu trên đó cũng mất rồi."
    - "Replica đồng bộ tốt chỉ trễ cỡ mili giây tới vài giây; chỉ replica cố ý đặt trễ mới còn dữ liệu."
    - "Transaction đã commit thì không rollback được nữa; đó chính là tính bền (durability)."
---

## Trả lời ngắn

**Failover đúng**: xác nhận primary chết bằng nhiều node, **chặn hẳn primary cũ** (fencing), đưa replica mới nhất lên, chuyển client. **Replica không phải backup** vì nó chép cả lỗi.

```mermaid
flowchart TD
  D["Quorum xác nhận<br/>primary chết"] --> F["Fencing primary cũ"]
  F --> P["Promote replica<br/>mới nhất"]
  P --> C["Chuyển client"]
  C --> R["Primary cũ<br/>thành replica"]
```

**3 ý phải nói:**

1. Phải chặn primary cũ trước.
2. Backup = bản full + log liên tục.
3. Backup chưa restore thử là chưa có.

## 1. Failover gồm những bước nào?

Giống đổi tài xế khi xe đang chạy: tài xế cũ phải buông vô lăng trước, không thì hai người cùng lái.
1. **Nhiều node cùng xác nhận** primary chết (Patroni + etcd, dịch vụ managed), không dựa một health check.
2. **Fencing**: tắt máy hoặc thu hồi quyền ghi của primary cũ; nó có thể chỉ bị đứt mạng và vẫn nhận ghi (**split-brain**, hai primary).
3. Promote replica mới nhất (bất đồng bộ thì có thể mất vài lần ghi cuối), chuyển client.

## 2. Vì sao replica không phải backup?

`DELETE` thiếu `WHERE` được chép sang replica **sau vài mili giây**. Backup thật là **bản full định kỳ + log liên tục**; khôi phục bằng cách restore bản full rồi phát lại log tới ngay trước sự cố (**PITR**, khôi phục theo thời điểm).
- PostgreSQL: pgBackRest + WAL archive, `recovery_target_time`.
- MySQL: XtraBackup + `mysqlbinlog --stop-datetime`.

## 3. RPO và RTO quyết định gì?

- **RPO**: được phép mất bao nhiêu dữ liệu; quyết định log phải chép ra ngoài thường xuyên cỡ nào.
- **RTO**: được phép sập bao lâu; quyết định kích thước bản full và tốc độ phát lại.

## Câu hỏi nối tiếp

- **Chống ransomware thế nào?** Backup ở tài khoản khác, không xoá được (object lock).
- **Delayed replica (trễ 1 giờ) có thay backup?** Không, chỉ là lưới an toàn nhanh.
- **Bẫy:** "Có 2 replica là đủ an toàn dữ liệu." Replica không chống được lỗi người dùng.
