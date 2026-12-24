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
  why: "Redis chỉ giữ cửa cho nhanh; nó có thể mất dữ liệu khi failover hoặc lệch với DB. Nguồn sự thật vẫn là câu UPDATE có điều kiện trong DB. `@Transactional` không bao được Redis."
  wrong:
    - "Atomic chỉ bảo đảm Redis đếm đúng. Redis failover có thể mất các lệnh ghi cuối, và counter có thể lệch với DB."
    - "`@Transactional` chỉ quản transaction của DB. Lệnh Redis không nằm trong đó, rollback cũng không hoàn lại `DECR`."
    - "TTL chỉ xoá key khi hết hạn chứ không đối chiếu với DB. Key mất thì bộ đếm tồn kho cũng mất."
---

## Trả lời ngắn

Chặn tải bằng **phòng chờ** và **giữ chỗ trong Redis**, nhưng chốt vé bằng **UPDATE có điều kiện trong DB**. Giữ chỗ có hạn 10 phút.

```mermaid
flowchart TD
  U["200k người"] --> W["Phòng chờ, cho vào dần"]
  W --> R["Redis: giữ chỗ atomic"]
  R --> D["DB: UPDATE có điều kiện"]
  D --> P["Thanh toán trong 10 phút"]
  P -->|"quá hạn"| X["Trả ghế lại"]
```

**3 ý phải nói:**

1. Phòng chờ biến cú dồn thành dòng đều.
2. Redis chắn tải, DB là nguồn sự thật.
3. Giữ chỗ có hạn, thanh toán idempotent.

## 1. Vì sao không cho mọi người vào thẳng DB?

Giống cửa hàng giảm giá: bảo vệ phát số, cho vào 500 người mỗi lượt. 200k người bấm cùng giây mà chỉ có 5k vé: **97% request chắc chắn thất bại**, không đáng chạm DB. **Phòng chờ** (waiting room) trả số thứ tự, cho vào theo tốc độ DB chịu được.

## 2. Chống bán quá thế nào?

- **Redis**: Lua script kiểm tra còn vé rồi trừ, atomic (không bị chen giữa); hết thì báo ngay.
- **DB**: `UPDATE show SET sold = sold + 1 WHERE id = ? AND sold < capacity`; 0 dòng là hết.
- **Chọn ghế cụ thể**: xem [schema giữ ghế](https://steelreed.com/interview/data-modeling/flight-booking-schema-seat-inventory/).

## 3. Giữ chỗ và thanh toán?

| Bước | Cách làm |
| --- | --- |
| Giữ chỗ | trạng thái `HELD`, `expires_at` +10 phút |
| Quá hạn | job trả ghế, cộng lại Redis |
| Thanh toán | idempotency key, callback trùng không trừ hai lần |

## Câu hỏi nối tiếp

- **Bot mua sạch?** Giới hạn 4 vé mỗi tài khoản, CAPTCHA ở cổng phòng chờ.
- **Redis failover mất số?** Đối soát lại từ DB; DB vẫn không cho bán quá.
- **Bẫy:** "`DECR` atomic là đủ." Thiếu DB chốt cuối thì Redis lệch là bán quá.
