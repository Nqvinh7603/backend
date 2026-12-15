---
title: "Review code distributed lock bằng Redis: 6 lỗi thường gặp"
description: "Đọc lại một cài đặt distributed lock bằng Redis từ code mẫu: giá trị khoá hằng số và DEL không so token, TTL nhân 1000 hai lần, lấy nhiều khoá song song, unlock bất đồng bộ, vòng retry, và lease hết hạn khi failover. Viết lại cho đúng, fencing token, và khi nào nên dùng lock của database."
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
```mermaid
flowchart TD
  A{"Lock cho việc gì?"} -->|"Dòng DB"| B["Điều kiện, version, FOR UPDATE"]
  A -->|"Việc ngoài DB"| C["SET token NX PX ttl"]
  C --> E["Làm việc trong lease"]
  E --> F["Unlock: Lua so token"]
  E -.->|"GC pause, failover"| G["Hai người cùng giữ"]
  G --> H["Fencing token ở tài nguyên"]
```

- Lấy: `SET key <token ngẫu nhiên> NX PX ttl`; nhả: script Lua so token rồi mới `DEL`.
- Giá trị hằng + `DEL` không so token: xoá khoá người khác, hai bên cùng vào vùng găng.
- Nhiều khoá: lấy tuần tự theo thứ tự đã sắp xếp, chỉ nhả khoá mình giữ.
- Redis lock là **lease**: GC pause hoặc failover làm hai người cùng giữ; cần **fencing token**.
- Dòng DB thì dùng câu lệnh có điều kiện, version, `FOR UPDATE` thay vì Redis lock.

**Đọc tiếp nếu:** bạn sắp duyệt một lock tự viết.
:::

::::sheet
### Lock để tiết kiệm hay để đúng
Câu hỏi đầu tiên khi review: lock này để **hiệu quả** (tránh làm một việc hai lần) hay để **đúng đắn** (hai bên cùng chạy là sai dữ liệu)?

| Loại | Ví dụ | Đủ chưa |
| --- | --- | --- |
| Hiệu quả | Hai pod cùng gửi email | Một node `SET NX PX` |
| Đúng đắn | Bán một ghế hai lần | Cần thêm fencing token |

### Lấy và nhả khoá đúng cách
Lấy bằng một lệnh nguyên tử có **token ngẫu nhiên** và TTL. Nhả và gia hạn đều phải **so token** trong script Lua, vì Redis chạy cả script không xen lệnh khác.

```lua
-- SET lock:order:42 <uuid> NX PX 30000
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
```

### Năm lỗi code trong bài mẫu
Code mẫu khoá bằng giá trị hằng `1` rồi `DEL` không so token, nên xoá nhầm khoá của người khác và hai bên cùng vào **vùng găng**.

- TTL nhân 1000 hai lần: 5 phút thành 9,5 năm
- Nhiều khoá lấy song song: giữ chéo, **livelock**
- Unlock bất đồng bộ trên thread pool không giới hạn
- Retry không jitter, `catch` trả `false` khi Redis chết

### Lease hết hạn và fencing token
Redis lock là **lease**: tự hết hạn. GC pause dài hơn TTL hoặc failover làm hai người cùng giữ; chỉ tài nguyên kiểm tra **fencing token** mới chặn được người cũ.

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

### Khi nào dùng lock của database
Phần lớn "cần distributed lock" thực ra là hai request ghi **cùng một dòng DB**. Khoá DB nằm trong transaction, tự nhả khi commit hoặc kết nối chết.

```mermaid
flowchart TD
  A{"Việc cần khoá"} -->|"Dòng DB"| B["UPDATE có điều kiện, unique"]
  B --> C["version hoặc FOR UPDATE"]
  A -->|"API ngoài, file, job"| D["Redis lock + token"]
```

### Ghi nhớ
- Lấy: `SET key token NX PX ttl`; nhả: Lua so token.
- Nhiều khoá: lấy tuần tự theo thứ tự đã sắp xếp.
- Thời lượng cấu hình dùng `Duration` (`30s`), không dùng `long` thuần.
- Cần đúng đắn: fencing token ở tài nguyên.
### Điểm phỏng vấn
- Vì sao unlock phải dùng Lua? → So token và xoá trong một bước nguyên tử.
- Redlock có đủ đúng đắn không? → Không, client bị pause vẫn ghi sai.
- Khi nào không cần Redis lock? → Dữ liệu là dòng DB: dùng điều kiện, version.
### Lỗi thường gặp
- Tin rằng Redis lock một mình đảm bảo đúng đắn.
- Thất bại giữa chừng rồi unlock cả khoá mình không lấy được.
- Nuốt `InterruptedException` trong `catch (Exception)` của vòng retry.
::::

## 1. Vấn đề

Dự án đặt vé có `RedisService.lock(key)` là `setIfAbsent(key, 1, ttl)`, `unlock(key)` là `delete(key)`. A lấy khoá TTL 200 ms rồi bị GC pause 300 ms; khoá hết hạn, B lấy; A tỉnh dậy và `unlock` xoá **khoá của B**; C lấy được. B và C cùng ở trong vùng găng.

## 2. Ý chính

Câu hỏi đầu tiên khi review (theo Martin Kleppmann): lock này để **tiết kiệm** (hai pod cùng gửi email: hỏng thì tốn thêm tài nguyên) hay để **đúng đắn** (bán một ghế cho hai người: hỏng thì sai dữ liệu)?

Redis lock như **thẻ giữ chỗ có hạn giờ**: hết giờ thì người khác được lấy, dù bạn chưa xong. Primitive đúng:

- **Lấy**: `SET lock:order:42 <token ngẫu nhiên> NX PX 30000`, một lệnh nguyên tử.
- **Nhả** và **gia hạn**: script Lua so token trước (`if GET == token then DEL`).

Sửa hết lỗi code, lock vẫn là **lease**: client pause lâu hơn TTL, hoặc failover (replica lên primary không có khoá vì replication bất đồng bộ) là hai người cùng giữ. Chữa thật bằng **fencing token**: mỗi lần lấy khoá có số tăng dần, tài nguyên từ chối ghi với số cũ hơn số đã thấy.

### 2.1 Khoá bằng gì?

| Cơ chế | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Câu lệnh có điều kiện, unique constraint, `version` | ghi vào chính dòng DB: thử trước | việc nằm ngoài DB |
| `SELECT ... FOR UPDATE`, advisory lock | đọc rồi quyết định trong một transaction | giữ khoá qua lời gọi API ngoài |
| Redis lock một node + token | lock **hiệu quả**: job trên nhiều pod | lock **đúng đắn** mà không có fencing |
| Redis lock + fencing token | việc ngoài transaction DB cần đúng đắn | tài nguyên không kiểm được token |

## 3. Trong Java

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

`Lease` là `AutoCloseable` nên không thể quên nhả. Redis lỗi thì `tryAcquire` ném exception, không trả "bận". Redisson (`RLock`) có token theo thread và watchdog gia hạn, nhưng vẫn không tự lo fencing.

::::deep[Năm lỗi code hay gặp, Redlock và Redisson]
| Lỗi | Hậu quả | Sửa |
| --- | --- | --- |
| Giá trị hằng + `DEL` không so token | xoá khoá người khác | token ngẫu nhiên + Lua |
| TTL nhân 1000 hai lần | `ttl: 300000` (5 phút) thành 9,5 năm | `Duration` trong `@ConfigurationProperties` (`ttl: 30s`) |
| Nhiều khoá song song, không thứ tự | giữ chéo, livelock; thất bại thì nhả cả khoá không lấy được | sắp xếp key, lấy tuần tự; hoặc Lua tất-cả-hoặc-không |
| Unlock bất đồng bộ trên thread pool | khoá còn sau khi method trả về, lỗi không ai thấy | unlock đồng bộ trong `finally` |
| Vòng retry nuốt lỗi, không jitter | ngủ vô ích, Redis lỗi thành "bận" | deadline + jitter, ném exception |

- **Redlock** (lấy khoá trên đa số N node độc lập) chữa được failover nếu giả định về đồng hồ và độ trễ đúng. Kleppmann chỉ ra nó không cứu được client bị pause: không lock dựa trên thời gian nào ngăn được.
- **Redisson watchdog** gia hạn mỗi `lockWatchdogTimeout/3` (10 giây một lần, vì mặc định là 30 giây) khi không đặt lease time. Giảm rủi ro hết hạn khi việc chạy lâu, nhưng JVM pause thì watchdog cũng pause.
- **Số đo**: Redis lock TTL 5 ms bọc 10 ms xử lý bán ra 311 vé cho chuyến bay 100 ghế; thêm kiểm `version` khi ghi (vai fencing token) thì bán đúng 100.
- **Nhiều khoá trên Cluster** bằng một script Lua: mọi key phải cùng slot, dùng hash tag `{flight:9}:seat:1`.
- `newCachedThreadPool` không giới hạn thread: Redis chậm thì mỗi lần nhả thêm một thread, service chết vì hết thread.
::::

## 4. Làm việc với AI

**Giao cho AI:** lớp `RedisLock` với token và Lua, test kịch bản pause (TTL 200 ms, ngủ 300 ms), test hai request giao nhau tập khoá.

**Tự kiểm:**

- [ ] Giá trị khoá là token ngẫu nhiên; unlock và gia hạn so token trong Lua.
- [ ] TTL là `Duration` có đơn vị, không `long` nhân tay.
- [ ] Nhiều khoá lấy theo thứ tự đã sắp xếp; thất bại chỉ nhả khoá mình giữ.
- [ ] Unlock đồng bộ trong `finally` hoặc try-with-resources.
- [ ] Lock cho đúng đắn có fencing token, hoặc thay bằng câu lệnh có điều kiện ở DB.

## 5. Bài tập

### Bài 1: Chọn cơ chế khoá cho đặt ghế

API giữ 1–4 ghế mỗi request, ghế ở bảng `seat(flight_id, seat_no, holder, held_until)` trên PostgreSQL. AI đề xuất "Redis lock theo từng ghế". Có cần không?

::::deep[Lời giải Bài 1]
Không. Giữ ghế là ghi vào chính các dòng DB, để DB tự khoá:

```sql
BEGIN;
SELECT seat_no FROM seat
WHERE flight_id = :f AND seat_no = ANY(:seats) AND (holder IS NULL OR held_until < now())
ORDER BY seat_no            -- thứ tự cố định: không deadlock giữa hai request giao nhau
FOR UPDATE;
-- đủ số ghế thì UPDATE ... SET holder = :user, held_until = now() + interval '10 minutes'; ngược lại ROLLBACK
COMMIT;
```

Một ghế thì một câu `UPDATE ... WHERE holder IS NULL` rồi kiểm số dòng là đủ. Redis lock chỉ cần nếu bước giữ ghế còn gọi hệ thống ngoài không chung transaction; khi đó kèm fencing token lưu trong bảng `seat`.
::::

### Bài 2: Đọc sự cố tài nguyên bị khoá cả đêm

Sau một lần pod bị OOM kill lúc 23:00, mọi request đặt vé cho chuyến FA634 trả "đang bận" tới sáng. `PTTL lock:flight:FA634` trả `299999987654`. Cấu hình `ttl: 300000`, code `lockTTL = ttlInSecond * 1000` rồi `lock(key, lockTTL * 1000)`. Chẩn đoán, việc làm ngay, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** TTL bị nhân 1000 hai lần: 300.000 ms thành 300.000.000.000 ms (~9,5 năm). Pod chết khi đang giữ khoá nên không ai nhả.
- **Ngay:** `DEL lock:flight:FA634` sau khi chắc không còn ai đang xử lý chuyến đó; quét các key `lock:*` có PTTL vô lý.
- **Sửa gốc:** cấu hình `Duration` (`ttl: 30s`), `@Validated` với giới hạn 1 giây tới vài phút để app không khởi động khi cấu hình sai; test đọc PTTL ngay sau khi lấy khoá.
::::

## Tóm tắt

- Lấy bằng `SET token NX PX`; nhả và gia hạn bằng Lua so token.
- Nhiều khoá: thứ tự đã sắp xếp, chỉ nhả khoá mình giữ.
- TTL là `Duration` có đơn vị; unlock đồng bộ.
- Redis lock là lease: lock cho đúng đắn cần fencing token.
- Dòng DB thì dùng cơ chế của DB, không dùng Redis lock.

Đọc thêm: [Optimistic và pessimistic locking](/posts/optimistic-va-pessimistic-locking).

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
