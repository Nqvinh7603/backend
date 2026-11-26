---
title: "Primary chết thì failover thế nào cho đúng, và vì sao replica không thay được backup + PITR?"
level: senior
access: pro
order: 1250
tags: [failover, backup, pitr, replication]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [primary-replica-replication-lag, read-your-writes-replica-routing-spring, acid-vs-base-cap-database]
---

## Trả lời ngắn

Failover đúng: xác nhận primary chết bằng nhiều nguồn, chọn replica mới nhất, fencing primary cũ, promote, chuyển client sang primary mới, rồi dựng lại primary cũ thành replica. Rủi ro chính là mất giao dịch chưa sao chép (RPO > 0 với async) và split-brain. Replica không phải backup vì nó chép cả lỗi: `DELETE` thiếu `WHERE` sang replica sau vài mili giây. Backup = bản full định kỳ + log liên tục (WAL/binlog) để khôi phục tới đúng một thời điểm (PITR).

## Giải thích sâu

### Failover

- **Phát hiện**: không dựa một health check; dùng quorum (Patroni + etcd, Orchestrator, dịch vụ managed).
- **Fencing** trước khi primary mới nhận ghi: tắt máy (STONITH), thu hồi lease trong etcd, gỡ VIP. Primary cũ có thể chỉ bị cô lập mạng và vẫn nhận ghi.
- **Client**: DNS TTL, cache DNS của JVM (`networkaddress.cache.ttl`), pool giữ connection cũ tới primary chết. Dùng endpoint ổn định (proxy/VIP) và `maxLifetime` hợp lý.
- Cần RPO = 0 thì bán đồng bộ/đồng bộ; diễn tập failover định kỳ.

### Backup và PITR

- PostgreSQL: `pg_basebackup` (hoặc pgBackRest) + WAL archive, restore rồi đặt `recovery_target_time` ngay trước sự cố.
- MySQL: XtraBackup + `mysqlbinlog --stop-datetime`.
- **RPO** (dữ liệu chấp nhận mất) quyết định log được chép ra ngoài thường xuyên cỡ nào; **RTO** (thời gian chấp nhận để chạy lại) quyết định kích thước bản full, tốc độ replay, có khi cần snapshot đĩa hoặc delayed replica.
- Backup chưa từng restore thử là chưa có backup.

### Log replication

MySQL binlog: STATEMENT (gọn nhưng sai với câu không tất định như `UUID()`, `UPDATE ... LIMIT`), ROW (luôn đúng, nền cho CDC; mặc định từ 8.0), MIXED. PostgreSQL physical streaming gửi WAL mức page: bản sao y hệt cả cluster, cùng major version; logical replication gửi thay đổi theo dòng của bảng chọn lọc, khác version được — dùng để nâng cấp ít downtime.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "RPO/RTO của hệ bạn là bao nhiêu?" — nêu số cụ thể và cách đo.
- Ý Senior: tách backup sang tài khoản/region khác, bất biến (object lock) để chống ransomware và xoá nhầm.
- Delayed replica (trễ 1 giờ) là lưới an toàn nhanh cho lỗi người dùng, không thay backup.
- **Hiểu lầm thường gặp:** có 2 replica là đủ an toàn dữ liệu.
