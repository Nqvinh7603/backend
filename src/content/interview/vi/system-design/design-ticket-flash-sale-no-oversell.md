---
status: hidden
title: "Thiết kế hệ thống bán vé concert: 200 nghìn người tranh 5 nghìn vé mà không bán quá số ghế?"
level: senior
access: pro
order: 610
subtopic: deep-designs
tags: [flash-sale, ticketing, oversell, waiting-room, redis]
posts: [thiet-ke-ban-ve-khong-ban-qua-so-ghe, dat-ve-may-bay-giu-ghe-dong-thoi]
related: [flight-booking-schema-seat-inventory, overload-protection-traffic-spike, idempotency-key-external-call-timeout]
quiz:
  question: "Flash sale 5.000 vé: giảm tồn kho trong Redis bằng `DECR` thành công. Còn thiếu gì để không bán quá số ghế?"
  options:
    - "Không thiếu gì: `DECR` của Redis là atomic nên đã đủ"
    - "DB vẫn trừ có điều kiện; Redis chỉ là cổng chặn tải"
    - "Thêm `@Transactional` quanh lệnh gọi Redis"
    - "Đặt TTL cho key tồn kho để tự sửa sai lệch"
  answer: 1
  why: "Redis chỉ lọc trước cho nhanh; nó có thể mất dữ liệu khi failover hoặc lệch với DB. Nguồn sự thật vẫn là câu UPDATE có điều kiện trong DB. `@Transactional` không bao được Redis."
  wrong:
    - "Atomic chỉ bảo đảm Redis đếm đúng. Redis failover có thể mất các lệnh ghi cuối, và counter có thể lệch với DB."
    - "`@Transactional` chỉ quản transaction của DB. Lệnh Redis không nằm trong đó, rollback cũng không hoàn lại `DECR`."
    - "TTL chỉ xoá key khi hết hạn chứ không đối chiếu với DB. Key mất thì bộ đếm tồn kho cũng mất."
---

## Trả lời ngắn

Phòng chờ cho người mua vào dần, Redis chặn bớt tải, còn vé chỉ được chốt khi `UPDATE` có điều kiện trong DB thành công.

```mermaid
flowchart TD
  U["200k người"] --> W["Phòng chờ, cho vào dần"]
  W --> R["Redis: giữ chỗ atomic"]
  R --> D["DB: UPDATE có điều kiện"]
  D --> P["Thanh toán trong 10 phút"]
  P -->|"quá hạn"| X["Trả ghế lại"]
```

**3 ý phải nói:**

1. Phòng chờ làm lượng truy cập đều lại.
2. Redis chặn tải, DB là nguồn sự thật.
3. Giữ chỗ có hạn, thanh toán idempotent.

## 1. Phòng chờ giới hạn số người vào mua cùng lúc

10 giờ mở bán, 200.000 người cùng giành 5.000 vé. Dù mỗi người chỉ mua một vé, 97,5% sẽ không mua được, không đáng để họ chạm tới DB.

Phòng chờ (waiting room) phát số thứ tự rồi cho vào từng nhóm, ví dụ 500 người mỗi lượt, theo tốc độ DB chịu được.

## 2. `UPDATE` có điều kiện trong DB chặn bán quá số ghế

Người được vào đi qua Redis trước. Một Lua script kiểm tra còn vé rồi trừ, không lệnh nào chen vào giữa được. Qua được Redis mới tới DB:

```sql
UPDATE show SET sold = sold + 1 WHERE id = ? AND sold < capacity;
```

Sửa được 0 dòng nghĩa là hết vé. Redis failover có thể mất vài lệnh ghi cuối và tưởng vẫn còn vé, nhưng câu này vẫn từ chối vé thứ 5.001. Bán theo ghế thì xem [schema giữ ghế](https://steelreed.com/interview/data-modeling/flight-booking-schema-seat-inventory/).

## 3. Giữ chỗ 10 phút và thanh toán idempotent

Sau câu `UPDATE`, đơn ở trạng thái `HELD` với `expires_at` là 10 phút sau. Một job đổi đơn quá hạn sang `EXPIRED`, giảm `sold` trong cùng transaction rồi cộng lại vé ở Redis.

Cổng thanh toán có thể gọi callback hai lần. Nhờ idempotency key, lần thứ hai chỉ nhận lại kết quả cũ. Tiền về sau khi hết hạn thì hoàn lại.

## Câu hỏi nối tiếp

- **Bot mua hết vé thì sao?** Giới hạn 4 vé mỗi tài khoản, đặt CAPTCHA ở cổng phòng chờ.
- **Redis failover làm sai bộ đếm?** Tính lại từ DB rồi ghi đè.
- **Bẫy:** Chỉ dựa vào `DECR` vì nó atomic thì vẫn có thể bán quá khi Redis lệch với DB. `@Transactional` không giúp được, vì rollback không hoàn lại `DECR`.
