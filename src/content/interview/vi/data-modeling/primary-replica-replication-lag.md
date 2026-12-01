---
title: "Primary–replica replication là gì, replication lag gây bug gì?"
level: junior
access: pro
order: 510
subtopic: replication-ha
tags: [replication, replica-lag]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [read-your-writes-replica-routing-spring, database-failover-backup-pitr, partition-vs-sharding]
quiz:
  question: "User vừa đổi tên hiển thị, nhận thành công, nhưng trang hồ sơ (đọc từ replica) vẫn hiện tên cũ vài giây. Vì sao?"
  options:
    - "Primary chưa commit dù đã báo thành công cho user"
    - "Replication lag: replica chưa phát lại kịp thay đổi từ primary"
    - "Thiếu semi-sync; bật semi-sync thì đọc replica luôn thấy dữ liệu mới"
    - "Query cache trên primary vẫn giữ bản cũ của dòng đó"
  answer: 1
  why: "Replica phát lại log sau primary một khoảng, trong lúc đó đọc replica thấy dữ liệu cũ. Semi-sync chỉ đảm bảo log đã tới replica, không đảm bảo đã áp dụng, nên không xoá lag đọc."
---

## Trả lời ngắn

**Primary** nhận mọi lệnh ghi và đẩy log (binlog/WAL) sang **replica** để phát lại và phục vụ đọc. **Replication lag** là khoảng trễ đó; trong lúc lag, đọc replica **thấy dữ liệu cũ**.

```mermaid
sequenceDiagram
  participant U as User
  participant P as Primary
  participant R as Replica
  U->>P: UPDATE tên mới, commit
  P-->>R: binlog/WAL, đang trễ
  U->>R: SELECT tên
  R-->>U: tên cũ
```

**3 ý phải nói:**

1. Primary ghi, replica phát lại log để **scale đọc**, sẵn sàng **failover**, chạy báo cáo/backup.
2. **Async** có thể mất ghi khi failover; **semi-sync** không mất giao dịch đã báo thành công (trừ khi timeout lùi về async) nhưng thêm một RTT, và **không xoá lag đọc**.
3. **Batch lớn** là thủ phạm hay gặp: chia nhỏ, dừng khi lag cao.

## 1. Lag gây bug gì?

- User đổi ảnh đại diện (ghi primary), trang hồ sơ ngay sau đọc replica nên **vẫn hiện ảnh cũ**; user tưởng lỗi và bấm lại.
- Tạo đơn xong chuyển sang trang chi tiết thì **báo 404**.

## 2. Bất đồng bộ và bán đồng bộ khác gì?

| Kiểu | Commit trả về khi | Được | Mất |
|---|---|---|---|
| Bất đồng bộ (mặc định MySQL, PostgreSQL streaming) | Primary ghi xong | Nhanh | Failover có thể mất vài giao dịch cuối |
| Bán đồng bộ (MySQL semi-sync) | Ít nhất một replica xác nhận đã **nhận** log | Không mất giao dịch đã báo thành công | Thêm một RTT mỗi commit |

- Quá `rpl_semi_sync_source_timeout` thì MySQL **tự lùi về bất đồng bộ**.
- PostgreSQL tương đương: `synchronous_standby_names` + `synchronous_commit`.
- Bán đồng bộ **không làm hết lag đọc**: chỉ chờ nhận, không chờ phát lại.

## 3. Lag tăng do đâu?

- **Transaction lớn** (xoá hàng triệu dòng, `ALTER TABLE`): replica phát lại cả khối.
- **Applier đơn luồng**, replica yếu hơn primary.
- **Query dài trên standby** chặn replay.

Lag vọt từ 200 ms lên 10 phút lúc 2 giờ sáng gần như chắc là **batch job**: đối chiếu cron, xem `SHOW REPLICA STATUS` hoặc `pg_stat_replication.replay_lag`, rồi chia job thành batch vài nghìn dòng, tự dừng khi lag vượt ngưỡng.

## Câu hỏi nối tiếp

- **Đảm bảo user thấy cái mình vừa ghi thế nào?** Read-your-writes: trả luôn dữ liệu vừa ghi, ghim primary, hoặc theo LSN/GTID.
- **Theo dõi lag ra sao?** Như một SLO (p99) có alert; định tuyến đọc phải loại replica lag quá ngưỡng.
- **Trang nào nên luôn đọc primary?** Luồng tiền và trạng thái quyết định ngay (thanh toán, giỏ hàng, số dư); trang tin, danh sách, báo cáo thì đọc replica được.
- **Bẫy:** "Thêm replica giúp scale ghi." Mỗi replica phát lại mọi lệnh ghi, nên tải ghi không giảm.
