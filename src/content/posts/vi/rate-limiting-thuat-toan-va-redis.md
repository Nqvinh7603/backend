---
title: "Rate limiting: năm thuật toán, token bucket trên Redis và thiết kế bộ giới hạn phân tán"
description: "Giới hạn 10 request mỗi phút mà vẫn lọt 20 request trong 2 giây. Sửa dần từ bộ đếm theo phút tới token bucket, rồi đưa nó lên Redis cho nhiều gateway dùng chung và tính trước lúc Redis chết."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [rate-limiting, token-bucket, redis, lua, api-gateway]
---

> Cụm bài **Cache trong system design**: [1. Cache nhiều tầng và bộ đếm](/posts/cache-nhieu-tang-va-bo-dem-quy-mo-lon) · **2. Rate limiting**

:::summary
Token bucket là lựa chọn mình dùng trước: mỗi khách chỉ tốn hai con số, và họ được gửi dồn một ít trong mức cho phép. Khi có nhiều gateway thì đọc, tính và ghi phải nằm trong một script Lua trên Redis. Nhớ quyết định từ đầu xem lúc Redis chết thì cho qua hay chặn lại.
:::

::::sheet
### Rate limiting là gì
Rate limiting giới hạn số request mỗi API key, user hoặc IP được gửi trong một khoảng thời gian. Request vượt mức nhận `429` kèm `Retry-After`.

- Nginx `limit_req` chặn sơ bộ theo IP.
- Gateway giới hạn theo API key và gói cước.
- Service giới hạn thao tác đắt, như OTP 3 lần/10 phút.
- Header `RateLimit-Remaining` giúp client tự điều tiết.

### So sánh các thuật toán rate limiting
Các thuật toán khác nhau ở khả năng chặn burst, bộ nhớ mỗi key và việc request có phải chờ.

| Thuật toán | Bộ nhớ/key | Điểm yếu |
| --- | --- | --- |
| Fixed window | 1 số | Lọt gấp đôi ở ranh giới hai cửa sổ |
| Sliding log | N mốc giờ | Tốn bộ nhớ |
| Sliding window counter | 2 số | Kết quả ước lượng, lệch nhỏ |
| Leaky bucket | hàng đợi | Request phải chờ |

### Cách token bucket hoạt động
Xô chứa tối đa **`capacity`** token, mỗi giây nạp **`rate`** token, mỗi request lấy một token. Chỉ cần lưu số token còn lại và lần tính gần nhất.

```mermaid
flowchart TD
  A["Request tới"] --> B["Nạp bù token theo thời gian trôi"]
  B --> C{"Còn token?"}
  C -->|có| D["Trừ 1 token, cho qua"]
  C -->|không| E["429 + Retry-After"]
```

### Token bucket trên Redis bằng Lua script
Các gateway dùng chung một xô ở Redis. Một **Lua script** làm cả đọc, tính và ghi để không lệnh nào chen vào giữa.

```lua
local s = redis.call('HMGET', KEYS[1],
                     'tokens', 'ts')
local tokens = tonumber(s[1]) or cap
local ts = tonumber(s[2]) or now
tokens = math.min(cap,
  tokens + (now - ts) / 1000 * rate)
local allowed = tokens >= req
if allowed then tokens = tokens - req end
redis.call('HSET', KEYS[1],
  'tokens', tokens, 'ts', now)
```

### Fail-open và fail-closed khi Redis chậm hoặc chết
Chọn trước theo mục đích của giới hạn. Tải cao thì mỗi gateway lấy token theo lô để bớt lượt gọi Redis.

| Chế độ | Khi nào |
| --- | --- |
| Fail-open, cho qua hết | Chia đều, chống lạm dụng nhẹ |
| Fail-closed, chặn hết | Gửi OTP, chuyển tiền |
| Kết hợp | Timeout 5–10 ms, circuit breaker, giới hạn cục bộ |

### Ghi nhớ
- Token bucket lưu 2 số mỗi key, chạy O(1), cho burst tới `capacity`.
- Cần request ra thật đều thì chọn leaky bucket.
- Lấy `now` từ lệnh `TIME` của Redis, không lấy từ máy gọi.
- Tải 200.000 request/s vượt sức một node Redis thì dùng Redis Cluster.
### Điểm phỏng vấn
- Fixed window có vấn đề gì? → Có thể lọt gấp đôi giới hạn ở ranh giới hai cửa sổ.
- Token bucket khác leaky bucket thế nào? → Token bucket cho burst, leaky bucket xếp hàng rồi cho ra đều.
- Vì sao GET rồi SET bị sai? → Hai gateway cùng đọc thấy còn 1 token và cùng cho qua.
### Lỗi thường gặp
- Nghĩ sliding window chặn được burst, trong khi 10 request vẫn đến được trong 100 ms.
- Không chọn trước fail-open hay fail-closed cho lúc Redis chết.
- Đọc, tính, ghi bằng code Java thay vì một Lua script.
::::

::::lab
**Nhiệm vụ:** Giới hạn mỗi tài khoản MiniWallet 5 lệnh chuyển mỗi phút bằng Redis (Phase 2); vượt thì `429` kèm `Retry-After`.

**Tự viết:** Lua script, `TransferRateLimiter`, lỗi `429` · **Được nhờ agent:** nạp script bằng `RedisScript`, khung test đồng thời.

1. Viết Lua sliding window trên ZSET `rl:transfer:{accountId}`: giờ lấy từ `TIME`, xoá mục quá 60 giây, dưới 5 thì `ZADD` và `PEXPIRE`.
2. `TransferController` gọi `TransferRateLimiter.tryAcquire(accountId)` trước khi chuyển; bị chặn thì `429 RATE_LIMITED` kèm `Retry-After`.
3. Gửi 7 lệnh từ A, một từ B: in status, kích thước ZSET, TTL.
4. Bắn 50 request đồng thời từ A: chỉ 5 `201`.
5. Viết bản fixed window (`INCR` key theo phút rồi `EXPIRE`); gửi 5 lệnh ở giây 59, 5 lệnh ở giây 00; so với Lua.

### Kết quả phải thấy
```text
7 transfers from A -> [201, 201, 201, 201, 201, 429(Retry-After 60), 429(Retry-After 60)]
transfer from B    -> 201 | rl:transfer:1 size = 5, ttl = 59 s | transfers in DB = 6
Lua sliding window : 50 concurrent from A -> {201=5, 429=45} | transfers = 5
10 transfers in 1265 ms across the minute boundary:
  fixed window (INCR + EXPIRE) -> {201=10}
  Lua sliding window           -> {201=5, 429=5}
```

### Thử phá
Bỏ Lua, làm cùng thuật toán bằng lệnh rời từ Java: `ZCARD` rồi `ZADD`. Bắn lại 50 request: hai lần chạy của mình lọt 12 và 36 lệnh thay vì 5, vì nhiều request cùng thấy "còn chỗ" trước khi ghi.

### Agent hỏi lại bạn
- Vì sao lấy giờ từ `TIME` của Redis, không từ từng instance?
- Redis chết thì chuyển tiền fail-open hay fail-closed?
- Crash giữa `INCR` và `EXPIRE` thì key ra sao?
::::

API của bạn cho mỗi khách 10 request một phút. Cách làm đầu tiên ai cũng nghĩ tới là một bộ đếm trong Redis, sang phút mới thì đếm lại từ 0. Một khách gửi 10 request lúc 00:59, thêm 10 request lúc 01:00. Cả 20 đều được qua, chỉ trong hai giây.

Bộ đếm chạy đúng như đã viết. Nó đếm theo phút trên đồng hồ, còn request của khách có thể dồn vào hai bên mốc chuyển phút. Cách này tên là fixed window. Nó hợp với những chỗ lọt gấp đôi một lúc cũng không sao, và từ Redis 8.8 chỉ cần một lệnh `INCREX` để vừa đếm, vừa chặn trên, vừa đặt hạn.

## Sliding log và sliding window counter đếm 60 giây gần nhất

Muốn chặt hơn thì ghi giờ của từng request, mỗi lần có request mới lại đếm xem 60 giây vừa rồi có bao nhiêu. Đây là sliding log. Nó chính xác, nhưng khách được 600 request mỗi phút thì phải nhớ 600 mốc giờ, nhân với số khách.

Sliding window counter chỉ giữ hai bộ đếm, phút này và phút trước, rồi ước lượng. Đang ở giây 18, phút này có 3 request, phút trước có 8. Cửa sổ 60 giây vẫn còn phủ 70% của phút trước, nên tính là 3 + 8 × 0,7 = 8,6, chưa tới 10 thì cho qua. Con số có lệch chút ít, đổi lại rất nhẹ.

Cả hai vẫn chỉ giới hạn tổng số. Mười request có thể tới trong 100 mili giây đầu, và nếu máy phía sau không chịu được đợt dồn đó thì bạn chưa bảo vệ được gì.

## Token bucket cho phép burst, leaky bucket cho request ra đều

Token bucket giới hạn riêng số request gửi dồn và tốc độ trung bình. Mỗi khách có một cái xô, token được thả vào đều đặn, ví dụ một cái mỗi giây, đầy thì thôi. Mỗi request lấy một token, xô rỗng thì bị từ chối. Sức chứa của xô là số request khách được gửi dồn một lúc, tốc độ thả là mức trung bình lâu dài. Hai điều đó chỉnh riêng được.

Bạn không cần luồng chạy nền nào để thả token. Chỉ cần lưu số token còn lại và lần tính gần nhất, request tới thì cộng bù theo thời gian đã trôi.

Leaky bucket thì xếp request vào hàng và cho ra đều đều, request nào cũng có thể phải chờ. Mình dùng nó khi gọi sang API của đối tác có hạn mức cứng. Còn chặn khách gọi vào thì mình chọn token bucket.

## Lua script trên Redis tránh race condition giữa các gateway

Có nhiều gateway thì cái xô phải nằm ở chỗ chung là Redis. Nếu code Java đọc số token về, trừ đi rồi ghi lại, hai gateway có thể cùng đọc thấy còn 1 và cùng cho qua. Đưa cả ba bước vào một script Lua, Redis chạy trọn script rồi mới tới lệnh khác:

```lua
-- KEYS[1] = rl:{apiKey}   ARGV: rate (token/s), capacity, requested
local rate, cap, req = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
local t = redis.call('TIME')                                  -- giờ của Redis, không của máy gọi
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local s = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(s[1]) or cap
local ts = tonumber(s[2]) or now
tokens = math.min(cap, tokens + (now - ts) / 1000 * rate)     -- nạp bù
local allowed = tokens >= req
if allowed then tokens = tokens - req end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(cap / rate * 1000) + 1000)
return { allowed and 1 or 0, tostring(tokens) }
-- Java: redis.execute(script, List.of("rl:" + apiKey), "1", "60", "1")
```

Giờ lấy từ lệnh `TIME` của Redis. Dùng giờ của từng gateway thì máy nào chạy nhanh vài giây sẽ thả token sớm vài giây. Lệnh `PEXPIRE` ở cuối dọn những xô không ai dùng nữa. Ví dụ gọi từ Java ở dòng cuối cho 1 token mỗi giây, xô chứa 60.

Khi từ chối thì trả `429` kèm `Retry-After` để khách biết lúc nào thử lại. Dùng thư viện thì Bucket4j chạy được với Redis. Guava và Resilience4j chỉ đếm trong một JVM, có 30 gateway thì khách được gấp 30 lần.

## Fail-open và fail-closed khi Redis chậm hoặc chết

Mỗi request giờ phải gọi Redis một lần, nên Redis chậm là cả API chậm theo. Đặt timeout 5 tới 10 ms cho lần gọi đó, và quyết định trước xem hết giờ thì làm gì.

Giới hạn để chia đều cho mọi người thì cứ cho qua (fail-open), vì chặn hết khách chỉ do bộ đếm hỏng thì tệ hơn. Giới hạn để bảo vệ thao tác tốn tiền hoặc rủi ro cao, như gửi SMS OTP hay chuyển tiền, thì chặn lại (fail-closed). Cách trung gian là dùng tạm một xô trong bộ nhớ của từng gateway, sức chứa bằng hạn mức chia cho số máy.

Tải thật cao thì mỗi gateway lấy một lần 20 token về dùng dần, bớt được phần lớn lượt gọi Redis. Tổng sẽ lệch chút ít, nên lô phải nhỏ so với cái xô.

## Bài tập

### Bài 1: Thiết kế rate limiter cho ba gói cước

Free được 60 request mỗi phút, Pro 1.000, Enterprise 10.000 và được dồn tới 2.000. Có 5 triệu API key, lúc cao nhất 150.000 request mỗi giây qua 30 gateway. Chọn thuật toán, tham số, chỗ lưu, và cách xử lý khi Redis chậm.

::::deep[Lời giải Bài 1]
Token bucket cho cả ba gói. Free thả 1 token mỗi giây, xô 60. Pro khoảng 16,7 mỗi giây, xô 1.000. Enterprise khoảng 167 mỗi giây, xô 2.000.

Lưu trong Redis Cluster với key `rl:{apiKey}`. 5 triệu key, mỗi key chừng 100 byte, là khoảng 500 MB. 150.000 lượt gọi mỗi giây cần 3 tới 4 master, mỗi master một replica. Enterprise lấy mỗi lần 50 token để giảm tải.

Timeout 10 ms. Quá nửa số lượt gọi lỗi trong 10 giây thì ngừng gọi Redis, chuyển sang Bucket4j trong bộ nhớ với hạn mức chia 30. Endpoint đọc thì cho qua, endpoint gửi SMS thì chặn.
::::

### Bài 2: Khả năng chặn burst của sliding window log

AI viết sliding window log bằng ZSET, giới hạn 600 request mỗi phút, và ghi "chặn được burst, an toàn cho API tìm kiếm chỉ chịu 20 request mỗi giây". Đúng không? Với 1 triệu key thì tốn bao nhiêu bộ nhớ?

::::deep[Lời giải Bài 2]
Không đúng. Nó chỉ giới hạn tổng 600 trong 60 giây, và 600 request đó có thể tới trong một giây, gấp 30 lần sức của API tìm kiếm. Cần thêm một token bucket thả 20 token mỗi giây với xô nhỏ, hoặc leaky bucket.

Bộ nhớ: mỗi key nhớ tới 600 mốc giờ, 1 triệu key là 600 triệu phần tử, hàng chục GB. Token bucket cho chừng đó key chỉ tốn khoảng 100 MB.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| rate limiting | /reɪt ˈlɪm.ɪ.tɪŋ/ | giới hạn tần suất | "Rate limiting protects downstream services from abusive clients." |
| token bucket | /ˈtoʊ.kən ˈbʌk.ɪt/ | xô token | "A token bucket allows short bursts up to its capacity." |
| leaky bucket | /ˈliː.ki ˈbʌk.ɪt/ | xô rò | "A leaky bucket smooths output to a constant rate." |
| burst | /bɝːst/ | dồn dập | "Fixed windows let through a burst at the boundary." |
| throttle | /ˈθrɑː.t̬əl/ | điều tiết, bóp tốc độ | "We throttle free-tier keys to sixty requests a minute." |
| fail open | /feɪl ˈoʊ.pən/ | lỗi thì cho qua | "For read endpoints we fail open if Redis is down." |
| fail closed | /feɪl kloʊzd/ | lỗi thì chặn | "OTP sending fails closed because each SMS costs money." |
| atomic | /əˈtɑː.mɪk/ | nguyên tử, không bị chen | "The Lua script makes the check-and-decrement atomic." |
| quota | /ˈkwoʊ.t̬ə/ | hạn mức | "Each plan has its own quota stored in the database." |
| backoff | /ˈbæk.ɑːf/ | lùi thời gian thử lại | "Clients should retry with exponential backoff after a 429." |
