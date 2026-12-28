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

Primary nhận mọi lệnh ghi rồi gửi log sang replica để phát lại và phục vụ đọc. Khoảng trễ đó là replication lag; đọc replica lúc này thì thấy dữ liệu cũ.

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

## 1. Đọc dữ liệu cũ từ replica do replication lag

Khách đổi tên xong vẫn thấy tên cũ, dù tên trong database đã đúng. Lệnh `UPDATE` commit ở primary, còn trang hồ sơ đọc từ replica chưa phát lại tới dòng đó.

Cùng nguyên nhân, đặt đơn xong chuyển sang trang chi tiết có thể gặp 404: đơn đã có ở primary, replica chưa biết.

## 2. Replication bất đồng bộ và semi-sync

Mặc định replication là bất đồng bộ. Primary ghi xong là trả lời ngay, nhưng nó chết đúng lúc thì có thể mất vài transaction cuối.

Với semi-sync của MySQL, primary đợi ít nhất một replica nhận được log rồi mới báo thành công, tốn thêm một vòng mạng. Chờ quá lâu (mặc định 10 giây) nó tự quay về bất đồng bộ. Replica nhận log chưa có nghĩa là đã phát lại, nên bật semi-sync rồi khách vẫn có thể thấy tên cũ.

Tiền và đơn hàng thì đáng bật.

## 3. Batch job lớn làm replication lag tăng

Lag tăng vọt thì xem lịch batch job trước. Một lệnh xoá hàng triệu dòng hay một `ALTER TABLE` lớn khiến replica phải phát lại nguyên khối. Chia thành lô vài nghìn dòng, tự dừng khi lag cao.

## Câu hỏi nối tiếp

- **Làm sao để user thấy cái mình vừa ghi?** Trả luôn dữ liệu vừa ghi, hoặc cho user đó đọc primary vài giây sau khi ghi.
- **Trang nào nên luôn đọc primary?** Thanh toán, giỏ hàng, số dư. Trang tin và danh sách đọc replica được.
- **Bẫy:** Thêm replica để chịu tải ghi. Replica nào cũng phải phát lại đủ mọi lệnh ghi, nên tải ghi không giảm.
