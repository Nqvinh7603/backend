---
status: hidden
title: "Thiết kế hệ thống bán vé không bán quá số ghế"
description: "200.000 người tranh 5.000 vé trong ba giây và hệ thống bán lố 143 vé. Cho người vào theo nhịp, để Redis chặn bớt, để database chốt, rồi lo tới người trả tiền ở phút thứ 11."
date: 2026-12-11
area: system-design
level: senior
access: pro
kind: practice
series: system-design
tags: [system-design, flash-sale, ticketing, oversell, waiting-room, redis]
---

:::summary
Phần lớn request trong đợt mở bán chắc chắn không mua được vé, nên cho chúng dừng ở phòng chờ và Redis. Database là nơi quyết định cuối cùng, bằng một câu UPDATE có điều kiện. Vé giữ chỗ có hạn 10 phút, và lúc tiền về phải kiểm lại xem chỗ đó còn được giữ hay không.
:::

Một đêm nhạc có 5.000 ghế, hệ thống bán ra 5.143 vé. 200.000 người bấm "Mua" trong ba giây đầu, khoảng 65.000 request mỗi giây. Hàng trăm request đọc cùng một số `sold` trước khi có ai kịp ghi. Một câu SQL đúng là hết bán lố, nhưng ngần ấy request cùng sửa một dòng thì database vẫn treo.

## Phòng chờ (waiting room) cho 500 người vào mỗi giây

**Hơn 97% số request chắc chắn không mua được vé, nên chặn chúng ở phòng chờ trước khi tới database.**

```mermaid
flowchart TD
  U["200k người bấm cùng lúc"] --> W["Phòng chờ: cho vào 500/giây"]
  W --> R["Redis Lua: còn vé thì giữ"]
  R --> D["DB: UPDATE ... WHERE sold < capacity"]
  D --> P["Thanh toán trong 10 phút"]
  P -->|"quá hạn"| X["Trả ghế, cộng lại Redis"]
```

1. Ai bấm mua cũng được phát số thứ tự và thấy trang chờ.
2. Hệ thống gọi vào 500 người mỗi giây.
3. Mỗi người một vé thì khoảng 10 giây là hết. Request của người còn lại không tới service bán vé.

500 là con số bạn tự chỉnh. Mọi lần giữ vé đều khoá cùng một dòng trong bảng `show`, nên hãy đo dòng đó chịu bao nhiêu lượt mỗi giây rồi đặt thấp hơn.

## Giữ vé bằng Redis Lua và UPDATE có điều kiện trong database

**Redis từ chối nhanh khi hết vé. Điều kiện trong câu `UPDATE` của database mới bảo đảm không bán lố.**

```java
static final String HOLD = """
    local left = tonumber(redis.call('GET', KEYS[1]) or '0')
    if left < tonumber(ARGV[1]) then return 0 end
    redis.call('DECRBY', KEYS[1], ARGV[1]); return 1""";
@Transactional
public HoldResult hold(long showId, long userId, int qty) {
    Long ok = redis.execute(holdScript, List.of("stock:" + showId), String.valueOf(qty));
    if (ok == 0) return HoldResult.SOLD_OUT;                       // phần lớn dừng ở đây
    int rows = jdbc.update("""
        UPDATE show SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity""", qty, showId, qty);
    if (rows == 0) {                                                // Redis lệch: DB chặn lại
        redis.opsForValue().increment("stock:" + showId, qty);
        return HoldResult.SOLD_OUT;
    }
    holds.insert(showId, userId, qty, now().plusMinutes(10));       // HELD, hết hạn sau 10 phút
    return HoldResult.HELD;
}
```

Redis chạy hết đoạn Lua rồi mới nhận lệnh khác, nên không request nào sửa số vé ở giữa được. Nhưng số trong Redis có thể lệch:

| Redis lệch vì | Hậu quả | Cách xử lý |
| --- | --- | --- |
| Mất vài lệnh ghi cuối khi máy dự phòng lên thay | Số vé cao hơn thật | `sold + ? <= capacity` nằm trong câu lệnh ghi nên vẫn không vượt 5.000 vé |
| Transaction bị rollback mà Redis không quay lại | Vài vé trống không ai mua được | Job đối soát hai con số và trả lại phần thiếu |

Khách được chọn ghế cụ thể thì phải khoá từng ghế theo một thứ tự cố định, xem [bài đặt vé máy bay](https://steelreed.com/posts/dat-ve-may-bay-giu-ghe-dong-thoi/).

## Thanh toán thành công sau khi vé giữ chỗ hết hạn

**Tiền có thể về sau khi vé đã trả lại kho, nên chỉ xuất vé khi đổi được trạng thái từ `HELD` sang `PAID`.**

Giữ chỗ phải có hạn, nếu không, vé của người đã đóng tab không bao giờ được bán lại. Sau 10 phút, một job đổi `HELD` thành `EXPIRED`, trừ `sold` và cộng lại vào Redis.

Khách trả tiền ở phút thứ 9, ngân hàng báo ở phút thứ 11. Lúc nhận tin, chạy `UPDATE hold SET status = 'PAID' WHERE id = ? AND status = 'HELD'` rồi xem số dòng:

| Kết quả | Việc cần làm |
| --- | --- |
| 1 dòng | Xuất vé |
| 0 dòng, đang là `PAID` | Tin báo tới lần hai, bỏ qua |
| 0 dòng, đang là `EXPIRED` | Thử giữ lại vé khác, không còn thì hoàn tiền |

Đặt hạn thật dài hơn đồng hồ khách thấy một hai phút thì ít gặp chuyện này hơn.

## Bài tập

### Bài 1: Chọn thiết kế cho shop bán 50 vé workshop mỗi tháng

AI đưa hai cách: (A) mọi request vào thẳng database, `SELECT ... FOR UPDATE` trên dòng `show`; (B) phòng chờ, Redis, rồi UPDATE có điều kiện. Shop của bạn bán 50 vé workshop mỗi tháng, mở bán lúc nào cũng được. Chọn cách nào, và khi nào thì đổi ý?

::::deep[Lời giải Bài 1]
Chọn A, và còn bỏ được cả `FOR UPDATE`: một câu UPDATE có điều kiện là đủ. Tải nhỏ và không có giờ cao điểm, nên thêm Redis với phòng chờ chỉ làm bạn phải vận hành và đối soát thêm hai thành phần.

Đổi sang B khi có giờ mở bán cố định và số người muốn mua gấp hàng chục lần số vé. Lúc đó mọi request đều chờ khoá của dòng `show`. Mỗi lần giữ khoá vài mili giây thì hệ thống chỉ bán được vài trăm vé mỗi giây, trong khi hàng chục nghìn request vẫn đang giữ connection để chờ.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| oversell | /ˌoʊ.vɚˈsel/ | bán quá số lượng | "The conditional update makes overselling impossible." |
| flash sale | /flæʃ seɪl/ | đợt bán chớp nhoáng | "A flash sale is a known spike at a fixed time." |
| waiting room | /ˈweɪ.t̬ɪŋ ruːm/ | phòng chờ ảo | "The waiting room admits 500 users per second." |
| hold | /hoʊld/ | giữ chỗ | "A hold expires after ten minutes if unpaid." |
| source of truth | /sɔːrs əv truːθ/ | nguồn sự thật | "Redis is a gate; the database is the source of truth." |
