---
title: "Primary chết thì failover thế nào cho đúng, và vì sao replica không thay được backup + PITR?"
level: senior
access: pro
order: 530
subtopic: replication-ha
tags: [failover, backup, pitr, replication]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [primary-replica-replication-lag, read-your-writes-replica-routing-spring, acid-vs-base-cap-database]
---

## Trả lời ngắn

**Failover đúng**: xác nhận primary chết bằng nhiều nguồn, chọn replica mới nhất, **fencing** (cô lập hẳn) primary cũ, promote, chuyển client, rồi dựng primary cũ thành replica. Rủi ro chính: **mất giao dịch chưa sao chép** (async nên RPO > 0) và **split-brain** (hai primary cùng nhận ghi). **Replica không phải backup**: nó chép cả lỗi. Backup = bản full định kỳ + log liên tục để khôi phục tới **đúng một thời điểm (PITR)**.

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

## Tóm tắt

- Failover: phát hiện bằng quorum, fencing, promote, chuyển client.
- Async replication có thể mất ghi; split-brain là rủi ro lớn nhất.
- Replica chép cả lỗi; backup = full + log, khôi phục PITR.
- RPO/RTO quyết định thiết kế backup.
- Backup chưa từng restore thử là chưa có backup.

## Câu hỏi nối tiếp

- **RPO/RTO của hệ bạn là bao nhiêu?** Nêu số cụ thể và cách đo; diễn tập failover định kỳ.
- **Chống ransomware, xoá nhầm thế nào?** Backup ở tài khoản/region khác, bất biến (object lock); delayed replica (trễ 1 giờ) là lưới an toàn nhanh, không thay backup.
- **Bẫy:** "Có 2 replica là đủ an toàn dữ liệu." Replica không chống được lỗi người dùng.

::::deep[Binlog format và hai kiểu replication của PostgreSQL]
MySQL binlog có ba dạng: STATEMENT (gọn nhưng sai với câu không tất định như `UUID()`, `UPDATE ... LIMIT`), ROW (luôn đúng, là nền cho CDC; mặc định từ 5.7.7), MIXED. PostgreSQL physical streaming gửi WAL mức page: bản sao y hệt cả cluster, phải cùng major version. Logical replication gửi thay đổi theo dòng của các bảng chọn lọc, khác version được, nên dùng để nâng cấp ít downtime.
::::
