---
title: "Review code distributed lock bằng Redis: 6 lỗi thường gặp"
description: "Đọc lại một cái khoá Redis của dự án đặt vé như khi duyệt pull request. Năm lỗi nằm trong code, lỗi thứ sáu còn nguyên sau khi sửa hết code, và phần cuối là lúc bạn nên bỏ hẳn khoá này để dùng khoá của database."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: practice
series: backend-advanced
tags: [redis, distributed-lock, lua-script, fencing-token, redlock, code-review]
---

> Cụm bài **Cache**: [1. Cache-aside và invalidation](/posts/cache-aside-va-invalidation) · [2. Sự cố cache: avalanche, breakdown, penetration](/posts/su-co-cache-avalanche-breakdown-penetration) · **3. Review code distributed lock bằng Redis**

:::summary
Khoá Redis phải ghi một mã ngẫu nhiên của người giữ, và lúc nhả phải so lại mã đó trong một lệnh nguyên tử. Làm đúng hết thì nó vẫn chỉ là khoá có hạn giờ, người bị treo lâu có thể tỉnh dậy và ghi đè lên người sau. Khi thứ cần giữ là một dòng trong database, dùng luôn khoá của database.
:::

::::sheet
### Lock để tránh làm trùng hay để giữ đúng dữ liệu
Khi review, hỏi trước xem lock này chỉ để tránh làm trùng việc hay để giữ đúng dữ liệu.

| Loại | Ví dụ | Cần dùng |
| --- | --- | --- |
| Hiệu quả | Hai pod cùng gửi một email | Một node với `SET NX PX` |
| Đúng đắn | Một ghế bị bán hai lần | Thêm fencing token |

### Lấy khoá bằng SET NX PX, nhả khoá bằng script Lua
Lấy khoá bằng một lệnh `SET` có token ngẫu nhiên và TTL. Khi nhả hoặc gia hạn, script Lua so token trước rồi mới làm.

```lua
-- SET lock:order:42 <uuid> NX PX 30000
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
```

### Năm lỗi code khi tự viết Redis lock
Code mẫu ghi giá trị khoá là `1` và gọi `DEL` mà không so token, nên xoá nhầm khoá của người khác và hai bên cùng vào **vùng găng**.

- TTL bị nhân 1000 hai lần nên 5 phút thành 9,5 năm
- Lấy nhiều khoá song song nên hai bên thử lại mãi (**livelock**)
- `unlock` chạy bất đồng bộ trên thread pool không giới hạn
- Vòng thử lại không có jitter, `catch` trả `false` cả khi Redis chết

### Khoá Redis hết hạn khi đang xử lý và fencing token
Khoá Redis là **lease**, tức khoá tự hết hạn. GC pause hoặc failover có thể làm hai người cùng giữ khoá, nên nơi nhận lệnh ghi phải kiểm tra **fencing token**.

```mermaid
sequenceDiagram
  participant A
  participant B
  participant DB
  A->>A: lấy khoá, token 1, rồi GC pause
  B->>DB: hết TTL, B lấy khoá, ghi token 2
  A->>DB: tỉnh dậy, ghi token 1
  DB-->>A: từ chối vì 1 nhỏ hơn 2
```

### Khi nào dùng khoá của database thay cho Redis lock
Nếu hai request ghi cùng một dòng thì dùng khoá của database. Khoá này tự nhả khi transaction kết thúc hoặc mất kết nối.

```mermaid
flowchart TD
  A{"Việc cần khoá"} -->|"Dòng DB"| B["UPDATE có điều kiện, unique"]
  B --> C["version hoặc FOR UPDATE"]
  A -->|"API ngoài, file, job"| D["Redis lock + token"]
```

### Ghi nhớ
- Lấy khoá bằng `SET key token NX PX ttl`, nhả bằng script Lua có so token.
- Cần nhiều khoá thì lấy lần lượt theo thứ tự đã sắp xếp.
- Cấu hình thời gian bằng `Duration` (`30s`), không dùng số `long` thiếu đơn vị.
- Cần đúng dữ liệu thì nơi nhận lệnh ghi phải kiểm tra fencing token.
### Điểm phỏng vấn
- Vì sao unlock phải dùng Lua? → Để so token và xoá khoá trong một bước nguyên tử.
- Redlock có đủ để giữ đúng dữ liệu không? → Không, client bị treo tỉnh dậy vẫn ghi đè.
- Khi nào không cần Redis lock? → Khi dữ liệu là một dòng trong database.
### Lỗi thường gặp
- Tin rằng chỉ cần Redis lock là dữ liệu luôn đúng.
- Lấy khoá thất bại giữa chừng rồi nhả cả khoá mình không giữ.
- Bắt `InterruptedException` trong `catch (Exception)` của vòng thử lại rồi bỏ qua.
::::

Pull request của dự án đặt vé có đoạn này, kèm dòng mô tả "đã xử lý bán trùng ghế":

```java
boolean lock(String key, long ttl) {
    return redis.opsForValue().setIfAbsent(key, 1, ttl, TimeUnit.MILLISECONDS);
}

void unlock(String key) {
    redis.delete(key);
}
```

Thử cho A lấy khoá với hạn 200 ms, rồi bị JVM dừng để dọn rác mất 300 ms. Khoá hết hạn, B lấy được. A tỉnh dậy, làm nốt việc và gọi `unlock`, xoá luôn khoá của B. C tới sau cũng lấy được. Lúc này B và C cùng đang bán một cái ghế.

## Giá trị của khoá phải là token ngẫu nhiên của người giữ

Giá trị của khoá là số `1`, giống nhau với mọi người, nên `unlock` không có cách nào biết khoá trong Redis còn là của mình không. Đó là lỗi thứ nhất.

Mỗi lần lấy khoá, sinh một mã ngẫu nhiên và ghi nó làm giá trị: `SET lock:order:42 <mã> NX PX 30000`. Lúc nhả thì so mã trước rồi mới xoá. Hai bước này phải nằm trong một script Lua, vì khoá có thể hết hạn đúng vào giữa. Redis 8.4 có sẵn lệnh làm việc đó là `DELEX key IFEQ <mã>`, Valkey 9 thì có `DELIFEQ`. Gia hạn khoá cũng phải so mã y như vậy.

## Bốn lỗi khác: TTL, nhiều khoá, unlock bất đồng bộ, retry

Đọc tiếp các hàm gọi tới `lock`, bạn gặp thêm bốn lỗi:

1. Hạn khoá bị nhân 1000 hai lần, ở hai lớp khác nhau. Cấu hình ghi 300.000, ý là 5 phút, ra tới Redis thành 9,5 năm. Khai báo bằng `Duration` và viết `ttl: 30s` thì không còn chỗ để nhầm.
2. Đặt nhiều ghế thì các khoá được lấy song song. Hai khách chọn chung vài ghế sẽ mỗi người giữ một nửa rồi cùng thất bại, thử lại, lại thất bại. Lấy lần lượt theo thứ tự đã sắp xếp, và khi hỏng giữa chừng thì chỉ nhả những khoá mình đang giữ.
3. `unlock` được đẩy sang một thread pool. Method trả về rồi mà khoá vẫn còn, nhả lỗi cũng không ai biết. Pool này lại không giới hạn số thread, nên khi Redis chậm, số thread cứ tăng cho tới khi service chết. Nhả ngay trong `finally`.
4. Vòng chờ khoá bắt mọi exception rồi trả `false`. Redis chết thì khách thấy "ghế đang bận". Đặt một hạn chót cho cả vòng chờ, nghỉ một khoảng ngẫu nhiên giữa các lần, còn lỗi kết nối thì ném ra ngoài.

## Khoá Redis hết hạn khi đang xử lý và fencing token

Sửa hết năm lỗi trên thì vẫn còn lỗi thứ sáu: hai người cùng giữ khoá. Trong ví dụ ở đầu bài, dù A không còn xoá nhầm khoá của B, A vẫn tỉnh dậy sau khi khoá đã hết hạn và vẫn ghi xuống database. Khoá nào có hạn giờ cũng gặp lỗi này. Redis failover sang replica cũng gây ra lỗi tương tự, khi replica chưa kịp nhận khoá vừa ghi.

Thử với một chuyến bay 100 ghế, khoá hạn 5 ms mà mỗi lượt xử lý mất 10 ms, kết quả là bán ra 311 vé.

Muốn chặn thì nơi nhận lệnh ghi phải tự kiểm. Mỗi lần cấp khoá kèm một số tăng dần, gọi là fencing token. Bảng ghế nhớ số lớn nhất nó từng thấy và từ chối số nhỏ hơn:

```java
try (var lease = lock.tryAcquire("order:" + orderId, Duration.ofSeconds(30), Duration.ofSeconds(2))
        .orElseThrow(() -> new OrderBusyException(orderId))) {      // bận thì 409
    // vùng găng: ngắn, mọi lời gọi ra ngoài có timeout
    int rows = jdbc.update("""
        UPDATE seat SET holder = ?, fence = ? WHERE id = ? AND fence < ?""",
        userId, lease.fence(), seatId, lease.fence());              // fencing token ở tài nguyên
    if (rows == 0) throw new StaleLeaseException(seatId);           // token cũ: người khác đã ghi
}   // close(): Lua so token rồi DEL, đồng bộ
// B ghi với token 2: true; A tỉnh dậy ghi với token 1: false
```

Khi câu lệnh ghi có kiểm tra phiên bản như vậy, bài thử trên bán đúng 100 vé.

Redisson làm sẵn mã người giữ và tự gia hạn khoá mỗi 10 giây khi bạn không đặt hạn, nên dùng nó tốt hơn tự viết. `RFencedLock` của nó còn cấp luôn số tăng dần. Nhưng JVM dừng thì phần gia hạn cũng dừng, và việc so số ở bảng ghế vẫn là của bạn. Redlock, tức lấy khoá trên đa số của nhiều node Redis, đỡ được chuyện một node chết và không đỡ được chuyện client bị treo.

## Khi nào dùng khoá của database thay cho Redis lock

Trước khi duyệt, hỏi người viết xem khoá hỏng thì chuyện gì xảy ra. Nếu chỉ là hai máy cùng gửi một báo cáo, khoá một node Redis với mã ngẫu nhiên là đủ. Nếu là bán một ghế cho hai người thì đừng chỉ dựa vào khoá Redis.

Với ghế, thứ cần giữ là một dòng trong bảng. `UPDATE ... WHERE holder IS NULL` rồi xem có dòng nào đổi không, vậy là xong, khoá tự nhả khi transaction kết thúc. Mình để dành khoá Redis cho việc nằm ngoài database, như gọi API của đối tác hay chạy job trên một máy duy nhất. Các cách khoá trong database có ở bài [optimistic và pessimistic locking](https://steelreed.com/posts/optimistic-va-pessimistic-locking/).

## Bài tập

### Bài 1: Có cần Redis lock khi giữ một tới bốn ghế

API giữ ghế nhận 1 tới 4 ghế mỗi lần, dữ liệu ở bảng `seat(flight_id, seat_no, holder, held_until)` trên PostgreSQL. AI đề xuất khoá Redis theo từng ghế. Bạn trả lời sao?

::::deep[Lời giải Bài 1]
Không cần. Giữ ghế là ghi vào chính những dòng đó, để database khoá:

```sql
BEGIN;
SELECT seat_no FROM seat
WHERE flight_id = :f AND seat_no = ANY(:seats) AND (holder IS NULL OR held_until < now())
ORDER BY seat_no            -- thứ tự cố định: không deadlock giữa hai request giao nhau
FOR UPDATE;
-- đủ số ghế thì UPDATE ... SET holder = :user, held_until = now() + interval '10 minutes'; ngược lại ROLLBACK
COMMIT;
```

`ORDER BY` làm hai khách chọn chung ghế luôn khoá theo cùng thứ tự, nên không chờ vòng quanh nhau. Chỉ một ghế thì một câu `UPDATE ... WHERE holder IS NULL` rồi đếm số dòng là đủ.

Mình đổi ý nếu bước giữ ghế còn phải gọi một hệ thống khác không chung transaction. Khi đó dùng khoá Redis, kèm fencing token lưu trong bảng `seat`.
::::

### Bài 2: Khoá Redis còn nguyên tới sáng sau khi pod bị tắt

Lúc 23:00 một pod hết bộ nhớ và bị tắt. Từ đó mọi người đặt vé chuyến FA634 đều nhận "đang bận" cho tới sáng. `PTTL lock:flight:FA634` trả `299999987654`. Cấu hình là `ttl: 300000`, code có `lockTTL = ttlInSecond * 1000` rồi `lock(key, lockTTL * 1000)`. Chuyện gì đã xảy ra, làm gì ngay, và sửa ở đâu?

::::deep[Lời giải Bài 2]
Hạn bị nhân 1000 hai lần, 300.000 thành 300.000.000.000 ms, tức khoảng 9,5 năm. Pod chết khi đang giữ khoá nên không ai nhả.

Làm ngay: chắc chắn không còn ai đang xử lý chuyến này rồi `DEL lock:flight:FA634`. Quét thêm các key `lock:*` xem còn cái nào có `PTTL` vô lý.

Sửa gốc: cấu hình bằng `Duration`, thêm `@Validated` giới hạn từ 1 giây tới vài phút để app không khởi động được với số sai. Viết một test đọc `PTTL` ngay sau khi lấy khoá.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| distributed lock | /dɪˈstrɪbjuːtɪd lɒk/ | khoá dùng chung giữa nhiều process | "We only use a distributed lock for work that isn't inside a database transaction." |
| lease | /liːs/ | khoá có thời hạn, tự hết | "A Redis lock is really a lease: it expires whether you're done or not." |
| critical section | /ˈkrɪtɪkl ˈsekʃn/ | vùng găng | "Keep the critical section short and give every call inside it a timeout." |
| fencing token | /ˈfensɪŋ ˈtəʊkən/ | số tăng dần để tài nguyên từ chối người giữ cũ | "The database rejects writes carrying an older fencing token." |
| failover | /ˈfeɪləʊvə/ | chuyển sang node dự phòng | "With asynchronous replication, a failover can lose a lock that was just acquired." |
| livelock | /ˈlaɪvlɒk/ | các bên vẫn chạy nhưng không ai tiến lên | "Acquiring keys in parallel without ordering led to a livelock under contention." |
| backoff | /ˈbækɒf/ | chờ tăng dần trước khi thử lại | "Retries use capped exponential backoff with jitter." |
| hash tag | /hæʃ tæɡ/ | phần `{...}` trong key quyết định slot trên Cluster | "We use a hash tag so all seat keys of a flight land in the same slot." |
| advisory lock | /ədˈvaɪzəri lɒk/ | khoá theo tên do DB quản lý | "A transaction-level Postgres advisory lock is released automatically at commit or rollback." |
| watchdog | /ˈwɒtʃdɒɡ/ | tiến trình tự gia hạn khoá | "Redisson's watchdog extends the lease while the holder is alive." |
