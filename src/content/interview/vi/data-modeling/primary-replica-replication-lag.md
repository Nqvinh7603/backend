---
title: "Primary–replica replication là gì, replication lag gây bug gì?"
level: junior
access: pro
order: 1020
tags: [replication, replica-lag]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [read-your-writes-replica-routing-spring, database-failover-backup-pitr, partition-vs-sharding]
---

## Trả lời ngắn

Primary nhận mọi lệnh ghi và đẩy log thay đổi (binlog/WAL) sang các replica; replica phát lại log đó và phục vụ đọc. Mục đích: scale đọc, có bản sao để failover, chạy báo cáo/backup không ảnh hưởng primary. Replication lag là khoảng trễ giữa lúc primary commit và lúc replica phát lại xong; trong khoảng đó đọc replica thấy dữ liệu cũ.

## Giải thích sâu

### Bug điển hình

User đổi ảnh đại diện, request ghi vào primary; trang hồ sơ ngay sau đó đọc từ replica nên vẫn hiện ảnh cũ, user tưởng lưu lỗi và bấm lại. Tương tự: tạo đơn xong chuyển sang trang chi tiết thì báo 404.

### Bất đồng bộ và bán đồng bộ

- **Bất đồng bộ** (mặc định MySQL, PostgreSQL streaming): commit trả về ngay khi primary ghi xong. Nhanh, nhưng failover có thể mất vài giao dịch cuối chưa kịp sang replica.
- **Bán đồng bộ** (MySQL semi-sync): commit chờ ít nhất một replica xác nhận đã *nhận* log. Không mất giao dịch đã báo thành công, đổi lại thêm một RTT mỗi commit; quá `rpl_semi_sync_source_timeout` thì tự lùi về bất đồng bộ. PostgreSQL tương đương là `synchronous_standby_names` + `synchronous_commit`.
- Bán đồng bộ **không** làm hết lag đọc, vì chỉ chờ nhận chứ không chờ phát lại.

### Lag tăng do đâu

Transaction lớn (xoá hàng triệu dòng, `ALTER TABLE`) mà replica phải phát lại cả khối, applier đơn luồng, replica yếu hơn primary, hoặc query dài trên standby chặn replay. Ví dụ lag vọt từ 200 ms lên 10 phút lúc 2 giờ sáng gần như chắc là batch job: đối chiếu với cron, xem `SHOW REPLICA STATUS` hoặc `pg_stat_replication.replay_lag`, rồi chia job thành batch vài nghìn dòng, tự dừng khi lag vượt ngưỡng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Làm sao đảm bảo user đọc thấy cái mình vừa ghi?" → read-your-writes.
- Dùng từ primary–replica (hoặc leader–follower) thay cho master–slave.
- Ý Senior: theo dõi lag như một SLO (p99) và alert; định tuyến đọc phải biết loại bỏ replica lag quá ngưỡng.
- **Hiểu lầm thường gặp:** thêm replica giúp scale ghi — mỗi replica phát lại mọi lệnh ghi, nên tải ghi không giảm.
