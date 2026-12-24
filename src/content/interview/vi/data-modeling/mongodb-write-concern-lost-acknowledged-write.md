---
title: "App đã nhận OK cho một lệnh ghi, primary sập, dữ liệu biến mất: vì sao?"
level: senior
access: pro
order: 870
subtopic: mongodb
tags: [mongodb, nosql, replication, durability]
posts: [chon-database-sql-nosql-newsql]
related: [primary-replica-replication-lag, database-failover-backup-pitr, acid-vs-base-cap-database]
quiz:
  question: "Replica set có 2 member chứa dữ liệu và 1 arbiter, app không đặt write concern. App nhận OK, primary sập ngay sau đó, lệnh ghi mất. Vì sao?"
  options:
    - "Read concern mặc định `local` làm lệnh ghi không được lưu"
    - "Arbiter giữ bản sao dữ liệu nhưng chép chậm hơn secondary"
    - "Mặc định `majority` vẫn cho rollback lệnh ghi đã báo OK"
    - "Cụm này mặc định `w: 1`, primary báo OK trước khi secondary chép xong"
  answer: 3
  why: "Có arbiter và số member chứa dữ liệu không lớn hơn đa số phiếu thì mặc định là `w: 1`. Lệnh ghi `w: 1` bị rollback nếu primary mất trước khi replicate."
  wrong:
    - "Read concern chỉ quyết định lệnh đọc thấy gì, không đổi cách lưu lệnh ghi."
    - "Arbiter chỉ bỏ phiếu, không chứa dữ liệu."
    - "Lệnh ghi được báo OK với `majority` thì không bị rollback."
---

## Trả lời ngắn

Lệnh ghi chạy với **write concern `w: 1`**: primary báo OK khi mới ghi ở chính nó. Primary sập trước khi secondary chép thì lệnh ghi bị **rollback**.

| | `w: 1` | `w: "majority"` |
|---|---|---|
| Báo OK khi | Primary ghi xong | Đa số member ghi xong |
| Sau failover | Có thể mất | Không rollback |
| Tốc độ | Nhanh hơn | Chờ replicate |

**3 ý phải nói:**

1. OK của `w: 1` chỉ là primary đã ghi.
2. `majority` thì không bị rollback.
3. Lệnh đọc cũng có mức: `local`, `majority`.

## 1. Mặc định là `majority` rồi, sao vẫn mất?

Từ 5.0, write concern mặc định là `majority` với phần lớn cụm. Vẫn có hai đường về `w: 1`: code hoặc connection string tự đặt `w=1`, hoặc cụm có arbiter. 2 member chứa dữ liệu và 1 arbiter thì mặc định là `w: 1`.

```js
db.payments.insertOne(
  { orderId: 1001, amount: 250000 },
  { writeConcern: { w: "majority", wtimeout: 5000 } }
)
```

## 2. Read concern liên quan gì?

Read concern mặc định là `local`: đọc được cả dữ liệu chưa tới đa số, có thể bị rollback sau đó. App đọc thấy đơn, gửi mail, rồi đơn biến mất. `majority` chỉ trả dữ liệu đã được đa số xác nhận.

## 3. Đọc từ secondary thì sao?

Read preference mặc định là `primary`. Đọc từ secondary để giảm tải thì có thể nhận dữ liệu cũ.

## Câu hỏi nối tiếp

- **Vậy dùng `majority` cho mọi thứ?** Tiền và đơn hàng thì có. Log hay lượt xem có thể dùng `w: 1` cho nhanh.
- **Hết `wtimeout` thì lệnh ghi bị huỷ?** Không. App nhận lỗi, nhưng dữ liệu đã ghi không bị gỡ. Coi kết quả là chưa biết, ghi lại theo kiểu idempotent.
- **Bẫy:** "Có replica set là không mất dữ liệu." Mất hay không là do write concern của từng lệnh ghi.
