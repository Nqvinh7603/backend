---
title: "Primary chết thì failover thế nào cho đúng, và vì sao replica không thay được backup + PITR?"
level: senior
access: pro
order: 530
subtopic: replication-ha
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
---

## Trả lời ngắn

**Failover đúng** = xác nhận chết bằng quorum, **fencing** primary cũ, promote replica mới nhất, chuyển client. **Replica không phải backup**: nó chép cả lỗi; backup là **full + log** để khôi phục **PITR**.

```mermaid
flowchart TD
  D["Quorum xác nhận<br/>primary chết"] --> F["Fencing primary cũ"]
  F --> P["Promote replica<br/>mới nhất"]
  P --> C["Chuyển client"]
  C --> R["Primary cũ<br/>thành replica"]
```

**3 ý phải nói:**

1. Rủi ro failover: async replication có thể **mất ghi** (RPO > 0) và **split-brain**, nên phải **fencing**.
2. **Replica chép cả lỗi** (`DELETE` nhầm); backup = **full định kỳ + log liên tục**, khôi phục tới đúng thời điểm (**PITR**).
3. **RPO/RTO** quyết định thiết kế backup; backup chưa từng **restore thử** là chưa có backup.

## 1. Failover gồm những bước nào?

1. **Phát hiện bằng quorum**, không dựa một health check: Patroni + etcd, Orchestrator, dịch vụ managed.
2. **Chọn replica mới nhất**.
3. **Fencing** trước khi primary mới nhận ghi: tắt máy (STONITH), thu hồi lease trong etcd, gỡ VIP. Primary cũ có thể chỉ bị cô lập mạng và vẫn nhận ghi.
4. **Promote** và **chuyển client**.
5. **Dựng lại** primary cũ thành replica.

## 2. Client chuyển sang primary mới có gì khó?

- **DNS TTL** và cache DNS của JVM (`networkaddress.cache.ttl`).
- **Pool giữ connection cũ** tới primary chết.
- Dùng endpoint ổn định (proxy/VIP) và `maxLifetime` hợp lý.

## 3. Vì sao replica không phải backup?

`DELETE` thiếu `WHERE` được chép sang replica **sau vài mili giây**. Backup thật:

| Database | Cách |
|---|---|
| PostgreSQL | `pg_basebackup` hoặc pgBackRest + WAL archive; restore rồi đặt `recovery_target_time` ngay trước sự cố |
| MySQL | XtraBackup + `mysqlbinlog --stop-datetime` |

## 4. RPO và RTO quyết định gì?

- **RPO** (lượng dữ liệu chấp nhận mất): log phải chép ra ngoài thường xuyên cỡ nào; cần RPO = 0 thì replica bán đồng bộ/đồng bộ.
- **RTO** (thời gian chấp nhận để chạy lại): kích thước bản full, tốc độ replay; có khi cần snapshot đĩa hoặc delayed replica.

## Câu hỏi nối tiếp

- **RPO/RTO của hệ bạn là bao nhiêu?** Nêu số cụ thể và cách đo; diễn tập failover định kỳ.
- **Chống ransomware, xoá nhầm thế nào?** Backup ở tài khoản/region khác, bất biến (object lock); delayed replica (trễ 1 giờ) là lưới an toàn nhanh, không thay backup.
- **Bẫy:** "Có 2 replica là đủ an toàn dữ liệu." Replica không chống được lỗi người dùng.

::::deep[Binlog format và hai kiểu replication của PostgreSQL]
MySQL binlog có ba dạng: STATEMENT (gọn nhưng sai với câu không tất định như `UUID()`, `UPDATE ... LIMIT`), ROW (luôn đúng, là nền cho CDC; mặc định từ 5.7.7), MIXED. PostgreSQL physical streaming gửi WAL mức page: bản sao y hệt cả cluster, phải cùng major version. Logical replication gửi thay đổi theo dòng của các bảng chọn lọc, khác version được, nên dùng để nâng cấp ít downtime.
::::
