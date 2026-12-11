---
status: hidden
title: "Thiết kế hệ thống bán vé không bán quá số ghế"
description: "Case study bán vé concert: 200 nghìn người tranh 5 nghìn vé. Phòng chờ cho vào theo nhịp, giữ chỗ atomic trong Redis bằng Lua, chốt vé bằng UPDATE có điều kiện trong DB, giữ chỗ hết hạn sau 10 phút và thanh toán có idempotency key."
date: 2026-12-11
area: system-design
level: senior
access: pro
kind: practice
series: system-design
tags: [system-design, flash-sale, ticketing, oversell, waiting-room, redis]
---

:::summary
```mermaid
flowchart TD
  U["200k người bấm cùng lúc"] --> W["Phòng chờ: cho vào 500/giây"]
  W --> R["Redis Lua: còn vé thì giữ"]
  R --> D["DB: UPDATE ... WHERE sold < capacity"]
  D --> P["Thanh toán trong 10 phút"]
  P -->|"quá hạn"| X["Trả ghế, cộng lại Redis"]
```

- 200k người, 5k vé: **97% request chắc chắn thất bại**; đừng để chúng chạm DB.
- **Phòng chờ** (waiting room) biến cú dồn thành dòng đều mà DB chịu được.
- **Redis** giữ cửa nhanh bằng Lua atomic; **DB** là nguồn sự thật, chốt bằng UPDATE có điều kiện.
- Giữ chỗ có hạn (10 phút); quá hạn thì job trả ghế.
- Thanh toán dùng **idempotency key**: callback đến hai lần vẫn chỉ trừ một vé.

**Đọc tiếp nếu:** hệ thống của bạn sắp mở bán thứ gì đó có số lượng giới hạn và giờ mở cố định.
:::

## 1. Vấn đề

20:00 mở bán 5.000 vé concert. 200.000 người bấm "Mua" trong 3 giây đầu, tức ~65.000 request/giây. Bản cũ đọc `sold`, kiểm tra trong Java rồi ghi: DB treo, và sau khi hồi lại thì có 5.143 vé đã bán.

## 2. Ý chính

Như cửa hàng giảm giá ngày khai trương: bảo vệ phát số ở cửa, mỗi lượt cho 500 người vào. Quầy thu ngân (DB) không bao giờ bị cả đám đông đè lên, và quầy vẫn đếm hàng thật lần cuối trước khi bán.

| Tầng | Việc | Nếu bỏ |
| --- | --- | --- |
| Phòng chờ | trả số thứ tự, cho vào theo nhịp | 65k request/giây dội vào service |
| Redis Lua | trừ tồn kho atomic, hết thì trả ngay | DB nhận cả request chắc chắn thua |
| DB | `UPDATE` có điều kiện, chốt vé | Redis lệch là bán quá |
| Giữ chỗ 10 phút | ghế quay lại nếu không trả tiền | vé bị "giữ ảo" mãi |

### 2.1 Vì sao không chỉ dùng Redis?

Redis có thể mất vài lệnh ghi cuối khi failover (máy dự phòng lên thay), và số trong Redis có thể lệch với DB sau một lỗi giữa chừng. Vì vậy Redis chỉ **chặn bớt**; DB mới **quyết định**. Chọn ghế cụ thể thì khoá theo thứ tự mã ghế, như trong bài [giữ ghế khi đặt đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi).

| Dùng khi | Không dùng khi |
| --- | --- |
| Số lượng ít, cầu gấp hàng chục lần cung | Hàng nhiều, ít tranh chấp: UPDATE có điều kiện là đủ |
| Giờ mở bán cố định, cú dồn biết trước | Tải đều cả ngày |

## 3. Trong Java

```java
// Lua: kiểm tra và trừ trong một bước, không ai chen giữa
static final String HOLD = """
    local left = tonumber(redis.call('GET', KEYS[1]) or '0')
    if left < tonumber(ARGV[1]) then return 0 end
    redis.call('DECRBY', KEYS[1], ARGV[1]); return 1""";
@Transactional
public HoldResult hold(long showId, long userId, int qty) {
    Long ok = redis.execute(holdScript, List.of("stock:" + showId), String.valueOf(qty));
    if (ok == 0) return HoldResult.SOLD_OUT;                       // 95%+ dừng ở đây
    int rows = jdbc.update("""
        UPDATE show SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity""", qty, showId, qty);
    if (rows == 0) {                                                // Redis lệch: DB chặn lại
        redis.opsForValue().increment("stock:" + showId, qty);
        return HoldResult.SOLD_OUT;
    }
    holds.insert(showId, userId, qty, now().plusMinutes(10));       // HELD, hết hạn sau 10 phút
    return HoldResult.HELD;
}
// 200k request, stock 5000: 5000 HELD, còn lại SOLD_OUT; sold không bao giờ > 5000
```

Ngôn ngữ khác: Go dùng `go-redis` với `Eval`; Node.js dùng `ioredis` với `defineCommand`.

## 4. Làm việc với AI

**Giao cho AI:** Lua script, job trả ghế quá hạn, test tải 10.000 luồng cùng mua.

**Tự kiểm:**

- [ ] Không có "đọc rồi kiểm tra trong Java rồi ghi" ở bất kỳ tầng nào.
- [ ] DB có điều kiện `sold + ? <= capacity` và kiểm tra số dòng.
- [ ] Giữ chỗ có `expires_at`; job trả ghế cộng lại cả Redis.
- [ ] Callback thanh toán dùng idempotency key.
- [ ] Test tải: sau khi chạy, `sold <= capacity`.

## 5. Bài tập

### Bài 1: Chọn giữa hai thiết kế

AI đưa hai phương án: (A) mọi request vào thẳng DB với `SELECT ... FOR UPDATE` trên dòng `show`; (B) phòng chờ + Redis + UPDATE có điều kiện. Shop bán 50 vé workshop mỗi tháng, mở bán lúc nào cũng được. Chọn cái nào?

::::deep[Lời giải Bài 1]
- Chọn **A** (hoặc đơn giản hơn: UPDATE có điều kiện, không cần `FOR UPDATE`). Tải nhỏ, không có cú dồn; thêm Redis và phòng chờ là thêm hai thứ phải vận hành và đối soát.
- Đổi sang **B** khi có giờ mở bán cố định và cầu gấp hàng chục lần cung: lúc đó dòng `show` thành dòng nóng, mỗi lần giữ khoá vài ms là trần vài trăm vé/giây.
::::

## Tóm tắt

- Phòng chờ chặn cú dồn trước khi tới service.
- Redis Lua giữ cửa nhanh; DB chốt bằng UPDATE có điều kiện.
- Giữ chỗ có hạn, job trả ghế quá hạn.
- Thanh toán idempotent; đối soát Redis với DB sau mỗi đợt bán.

Đọc thêm: [Đặt vé máy bay: giữ ghế đúng khi nhiều người cùng đặt](/posts/dat-ve-may-bay-giu-ghe-dong-thoi).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| oversell | /ˌoʊ.vɚˈsel/ | bán quá số lượng | "The conditional update makes overselling impossible." |
| flash sale | /flæʃ seɪl/ | đợt bán chớp nhoáng | "A flash sale is a known spike at a fixed time." |
| waiting room | /ˈweɪ.t̬ɪŋ ruːm/ | phòng chờ ảo | "The waiting room admits 500 users per second." |
| hold | /hoʊld/ | giữ chỗ | "A hold expires after ten minutes if unpaid." |
| source of truth | /sɔːrs əv truːθ/ | nguồn sự thật | "Redis is a gate; the database is the source of truth." |
