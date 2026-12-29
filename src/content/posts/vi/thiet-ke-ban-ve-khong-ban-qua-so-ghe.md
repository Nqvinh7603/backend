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

Sáng hôm sau đếm lại thì hệ thống đã bán 5.143 vé cho một đêm nhạc có 5.000 ghế. Tối trước đó 200.000 người bấm "Mua" trong ba giây đầu, khoảng 65.000 request mỗi giây. Code đọc cột `sold`, thấy còn chỗ thì cộng thêm rồi ghi lại. Hàng trăm request đọc cùng một con số trước khi có ai kịp ghi, và 143 người cầm vé không có ghế.

Sửa cho hết bán lố thì chỉ cần một câu SQL đúng. Nhưng 65.000 request mỗi giây cùng sửa một dòng thì database vẫn treo. Với 5.000 vé cho 200.000 người, hơn 97% số request chắc chắn không mua được vé, nên việc đầu tiên là chặn chúng trước khi tới database.

## Phòng chờ (waiting room) cho 500 người vào mỗi giây

Ai bấm mua cũng được phát một số thứ tự và thấy trang chờ. Hệ thống gọi vào từng đợt, 500 người mỗi giây. Nếu ai cũng mua một vé thì khoảng 10 giây là hết, người còn lại nhận tin hết vé mà request của họ không tới service bán vé.

```mermaid
flowchart TD
  U["200k người bấm cùng lúc"] --> W["Phòng chờ: cho vào 500/giây"]
  W --> R["Redis Lua: còn vé thì giữ"]
  R --> D["DB: UPDATE ... WHERE sold < capacity"]
  D --> P["Thanh toán trong 10 phút"]
  P -->|"quá hạn"| X["Trả ghế, cộng lại Redis"]
```

500 là con số bạn tự chỉnh. Mọi lần giữ vé đều sửa cùng một dòng trong bảng `show`, mà dòng đó mỗi lúc chỉ một transaction được khoá. Đo xem nó chịu bao nhiêu lượt mỗi giây rồi đặt thấp hơn.

## Giữ vé bằng Redis Lua và UPDATE có điều kiện trong database

Request của người được gọi vào sẽ tới Redis trước. Một đoạn Lua kiểm xem còn vé không rồi trừ luôn số vé. Redis chạy hết đoạn đó rồi mới nhận lệnh khác, nên không request nào sửa số vé ở giữa được. Hết vé thì hệ thống trả lời ngay.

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

Đã trừ trong Redis rồi mà vẫn cần câu `UPDATE` phía dưới, vì Redis có thể mất vài lệnh ghi cuối khi máy dự phòng lên thay. Lúc đó số vé trong Redis cao hơn số vé thật. Điều kiện `sold + ? <= capacity` nằm trong chính câu lệnh ghi, nên dù số trong Redis sai, database cũng không bán vượt 5.000 vé.

Redis cũng có thể lệch theo chiều ngược lại, và trường hợp này ít nghiêm trọng hơn. Transaction bị rollback thì database quay lại như cũ, còn Redis thì không, nên có vài vé còn trống mà không ai mua được. Hãy có một job đối soát hai con số và trả lại phần thiếu.

Nếu khách được chọn ghế cụ thể thì phải khoá từng ghế theo một thứ tự cố định, phần đó có ở [bài đặt vé máy bay](https://steelreed.com/posts/dat-ve-may-bay-giu-ghe-dong-thoi/).

## Thanh toán thành công sau khi vé giữ chỗ hết hạn

Giữ chỗ mà không có hạn thì vé của người đã đóng tab không bao giờ được bán lại. Sau 10 phút, một job đổi `HELD` thành `EXPIRED`, trừ lại `sold` và cộng lại vào Redis.

Rồi sẽ có người bấm thanh toán ở phút thứ 9 và ngân hàng báo kết quả ở phút thứ 11, khi vé đã trả lại kho. Vì vậy lúc nhận tin từ cổng thanh toán, đừng xuất vé ngay. Chạy `UPDATE hold SET status = 'PAID' WHERE id = ? AND status = 'HELD'` và xem số dòng. Được 1 thì xuất vé. Được 0 thì xem trạng thái hiện tại: đã `PAID` là tin báo tới lần hai, bỏ qua; đã `EXPIRED` thì thử giữ lại vé khác, không còn thì hoàn tiền. Có thể để hạn thật dài hơn đồng hồ khách nhìn thấy một hai phút, sẽ bớt được nhiều trường hợp như vậy.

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
