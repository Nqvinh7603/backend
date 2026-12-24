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
  wrong:
    - "Primary chỉ báo thành công sau khi đã commit; chỗ trễ nằm ở đường từ primary sang replica."
    - "Semi-sync chỉ đảm bảo log đã tới replica, chưa chắc đã được áp dụng, nên đọc replica vẫn có thể thấy dữ liệu cũ."
    - "Trang hồ sơ đọc từ replica, nên cache gì trên primary cũng không ảnh hưởng tới kết quả này."
---

## Trả lời ngắn

**Primary** nhận mọi lệnh ghi và gửi log thay đổi sang **replica** để phát lại và phục vụ đọc. **Replication lag** là độ trễ đó; trong lúc trễ, đọc replica **thấy dữ liệu cũ**.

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

1. Replica giúp đọc, không giúp ghi.
2. Lag làm đọc thấy bản cũ.
3. Batch lớn hay gây lag.

## 1. Lag gây bug gì?

Giống bảng tin chi nhánh chép từ trụ sở: trụ sở vừa sửa, chi nhánh chưa chép kịp thì vẫn hiện bản cũ.
- User đổi tên, trang hồ sơ đọc replica **vẫn hiện tên cũ**.
- Tạo đơn xong chuyển sang trang chi tiết thì **báo 404**.

## 2. Bất đồng bộ và bán đồng bộ khác gì?

| Kiểu | Commit trả về khi | Được | Mất |
|---|---|---|---|
| bất đồng bộ (mặc định) | primary ghi xong | nhanh | failover có thể mất vài transaction cuối |
| bán đồng bộ (semi-sync) | ít nhất một replica **nhận** log | không mất transaction đã báo thành công | chậm thêm một vòng mạng |

Bán đồng bộ chỉ chờ replica **nhận**, không chờ **phát lại**, nên vẫn có lag đọc.

## 3. Lag tăng do đâu?

Thủ phạm hay gặp là **transaction lớn** (xoá hàng triệu dòng, `ALTER TABLE`): replica phát lại cả khối. Lag vọt lên 10 phút lúc 2 giờ sáng gần như chắc là batch job: chia lô vài nghìn dòng, tự dừng khi lag cao.

## Câu hỏi nối tiếp

- **Đảm bảo user thấy cái mình vừa ghi?** Trả luôn dữ liệu vừa ghi, hoặc đọc primary vài giây sau khi ghi.
- **Trang nào nên luôn đọc primary?** Thanh toán, giỏ hàng, số dư; trang tin, danh sách thì đọc replica được.
- **Bẫy:** "Thêm replica giúp scale ghi." Mỗi replica phát lại mọi lệnh ghi, nên tải ghi không giảm.
