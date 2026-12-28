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

Lệnh ghi chạy với write concern `w: 1`: primary báo OK khi mới ghi ở chính nó. Primary sập trước khi secondary chép thì lệnh ghi bị rollback.

| | `w: 1` | `w: "majority"` |
|---|---|---|
| Báo OK khi | Primary ghi xong | Đa số member ghi xong |
| Sau failover | Có thể mất | Không rollback |
| Tốc độ | Nhanh hơn | Chờ replicate |

**3 ý phải nói:**

1. OK của `w: 1` chỉ là primary đã ghi.
2. `majority` thì không bị rollback.
3. Lệnh đọc cũng có mức: `local`, `majority`.

## 1. Vì sao lệnh ghi `w: 1` mất sau failover

`insertOne` cho đơn 1001 xong trên primary, app nhận OK và báo khách đã thanh toán. Ngay sau đó primary sập. Secondary lên thay chưa hề nhận khoản này, nên máy cũ quay lại phải gỡ nó đi cho khớp.

Đợi đa số member ghi xong thì khoản tiền còn nguyên sau failover:

```js
db.payments.insertOne(
  { orderId: 1001, amount: 250000 },
  { writeConcern: { w: "majority", wtimeout: 5000 } }
)
```

## 2. Write concern mặc định khi cụm có arbiter

Từ MongoDB 5.0, phần lớn cụm mặc định là `majority`. Cụm 2 member chứa dữ liệu cộng 1 arbiter thì mặc định là `w: 1`, vì arbiter chỉ bỏ phiếu, không giữ dữ liệu. Cũng nên tìm `w=1` trong code và connection string.

## 3. Read concern `local` và `majority` khi đọc

Read concern mặc định là `local`, trả cả dữ liệu có thể bị rollback sau đó. Mức `majority` chỉ trả thứ đa số đã xác nhận. Còn đọc từ secondary để giảm tải thì có lúc nhận dữ liệu cũ.

## Câu hỏi nối tiếp

- **Vậy dùng `majority` cho mọi thứ?** Tiền và đơn hàng thì có. Log hay lượt xem dùng `w: 1` cho nhanh.
- **Hết `wtimeout` thì lệnh ghi bị huỷ?** Không, dữ liệu đã ghi vẫn còn. Coi như chưa biết kết quả và thử lại theo kiểu idempotent.
- **Bẫy:** Thấy có replica set rồi yên tâm là không mất dữ liệu. Bản sao chỉ cứu được những gì đã chép sang.
