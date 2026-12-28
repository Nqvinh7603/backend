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
  why: "Replica chép cả lệnh `DELETE` nhầm trong vài mili giây nên không dùng để khôi phục được. Chỉ backup full + log liên tục mới khôi phục được tới đúng thời điểm trước sự cố."
  wrong:
    - "Replica đã phát lại lệnh `DELETE` gần như ngay lập tức, nên dữ liệu trên đó cũng mất rồi."
    - "Replica đồng bộ tốt chỉ trễ cỡ mili giây tới vài giây; chỉ replica cố ý đặt trễ mới còn dữ liệu."
    - "Transaction đã commit thì không rollback được nữa; đó chính là tính bền (durability)."
---

## Trả lời ngắn

Failover: nhiều node xác nhận primary chết, chặn primary cũ (fencing), promote replica mới nhất, chuyển client. Replica chép cả lệnh xoá nhầm nên không thay được backup.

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

## 1. Fencing primary cũ trước khi promote replica

Health check gọi primary và bị timeout. Primary có thể đã chết, hoặc chỉ đứt mạng và vẫn đang nhận ghi. Promote replica ngay thì dễ có hai primary cùng ghi (split-brain). Thứ tự đúng là:

1. Nhiều node cùng xác nhận primary chết, ví dụ Patroni với etcd hoặc dịch vụ managed.
2. Tắt máy hoặc thu quyền ghi của primary cũ.
3. Promote replica mới nhất rồi chuyển client sang.

Nếu replication bất đồng bộ, vài lần ghi cuối có thể mất.

## 2. PITR khôi phục về ngay trước lệnh DELETE nhầm

10:00 có người chạy `DELETE` thiếu `WHERE`. Replica nhận lệnh đó sau vài mili giây, nên dữ liệu ở đó cũng mất. Phải restore bản full gần nhất rồi phát lại log tới ngay trước 10:00, gọi là PITR (point-in-time recovery).

PostgreSQL dùng pgBackRest và WAL archive với `recovery_target_time`; MySQL dùng XtraBackup và `mysqlbinlog --stop-datetime`.

## 3. RPO và RTO quyết định lịch backup

RPO là lượng dữ liệu được phép mất: chép log ra ngoài 5 phút một lần thì mất tối đa khoảng 5 phút. RTO là thời gian được phép ngừng, gồm cả restore và phát lại log. Muốn RTO ngắn thì chụp bản full thường xuyên hơn.

## Câu hỏi nối tiếp

- **Chống ransomware thế nào?** Để backup ở tài khoản khác và bật object lock để không ai xoá được.
- **Replica cố ý trễ 1 giờ có thay được backup không?** Không. Quá 1 giờ mới phát hiện thì lỗi cũng đã chép sang.
- **Bẫy:** Có hai replica nên bỏ qua backup. Replica cứu được khi hỏng máy, còn lệnh xoá nhầm thì cả hai cùng chạy theo.
