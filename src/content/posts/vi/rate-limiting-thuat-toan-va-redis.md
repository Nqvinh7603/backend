---
title: "Rate limiting: năm thuật toán, token bucket trên Redis và thiết kế bộ giới hạn phân tán"
description: "Fixed window, sliding log, sliding window counter, leaky bucket và token bucket so trên cùng một ví dụ; vì sao token bucket thường được chọn; cài token bucket bằng Redis Lua, mẹo lấy token theo lô, và các quyết định khi Redis chậm hay chết."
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
```mermaid
flowchart LR
  C["Client"] --> G["API Gateway"]
  G -->|"Lua: nạp bù, lấy token"| R[("Redis")]
  G -->|"còn token"| S["Service"]
  G -->|"hết token: 429 + Retry-After"| C
```

- Fixed window đơn giản nhất nhưng cho lọt gấp đôi giới hạn ở ranh giới hai cửa sổ.
- Sliding window counter ước lượng bằng trung bình có trọng số hai cửa sổ: chính xác hơn, vẫn chỉ 2 counter.
- Token bucket chỉ lưu hai số, cho burst có kiểm soát: lựa chọn mặc định; leaky bucket khi cần đầu ra tuyệt đối đều.
- Phân tán: một Lua script trên Redis để đọc-tính-ghi atomic; lấy token theo lô để bớt round-trip.
- Bẫy số 1: không quyết định trước khi Redis chết thì làm gì (fail-open hay fail-closed).

**Đọc tiếp nếu:** bạn sắp giới hạn request theo API key trên nhiều gateway.
:::

::::sheet
### Rate limiting là gì
Giới hạn số request một **chủ thể** (API key, user, IP) gửi trong một khoảng thời gian, để chống lạm dụng và bảo vệ phía sau. Vượt thì trả **`429`** kèm `Retry-After`.

- Nginx `limit_req`: chặn thô theo IP
- Gateway: theo API key và gói cước
- Trong service: thao tác đắt, như OTP 3 lần/10 phút
- Header `RateLimit-Remaining` để client tự điều tiết

### Năm thuật toán
Khác nhau ở ba điểm: burst ở ranh giới, bộ nhớ mỗi key, request có phải chờ không. Ví dụ: 10 request/phút.

| Thuật toán | Bộ nhớ/key | Điểm yếu |
| --- | --- | --- |
| Fixed window | 1 số | Lọt ×2 ở ranh giới |
| Sliding log | N timestamp | Tốn bộ nhớ |
| Sliding counter | 2 số | Ước lượng, sai số nhỏ |
| Leaky bucket | hàng đợi | Request phải chờ |

### Token bucket
Xô chứa tối đa **`capacity`** token, nạp **`rate`** token/giây; mỗi request lấy một token. Chỉ lưu hai số: token còn lại và lúc nạp gần nhất.

```mermaid
flowchart TD
  A["Request tới"] --> B["Nạp bù token theo thời gian trôi"]
  B --> C{"Còn token?"}
  C -->|có| D["Trừ 1 token, cho qua"]
  C -->|không| E["429 + Retry-After"]
```

### Phân tán trên Redis
Nhiều gateway chia chung một xô nên trạng thái nằm ở Redis. Đọc, tính, ghi nằm trong **một Lua script** chạy atomic.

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

### Khi Redis chậm hay chết
Quyết định trước theo mục đích giới hạn. Lấy token **theo lô** để bớt một round-trip mỗi request.

| Chế độ | Khi nào |
| --- | --- |
| Fail-open, cho qua hết | Công bằng, chống lạm dụng nhẹ |
| Fail-closed, chặn hết | Gửi OTP, chuyển tiền |
| Kết hợp | Timeout 5–10 ms, circuit breaker, giới hạn cục bộ |

### Ghi nhớ
- Token bucket: 2 số/key, O(1), cho burst tới `capacity`.
- Cần đầu ra tuyệt đối đều thì chọn leaky bucket.
- `now` lấy từ Redis `TIME`, không lấy từ máy gọi.
- 200K request/s vượt một node Redis: dùng Redis Cluster.
### Điểm phỏng vấn
- Fixed window có vấn đề gì? → Lọt gấp đôi giới hạn ở ranh giới cửa sổ.
- Token bucket khác leaky bucket? → Token cho burst; leaky bắt chờ, xả đều.
- Vì sao GET rồi SET là sai? → Hai instance cùng đọc "còn 1", cả hai qua.
### Lỗi thường gặp
- Nghĩ sliding window chặn burst: 10 request vẫn đến trong 100 ms.
- Không quyết trước fail-open hay fail-closed khi Redis chết.
- Đọc-tính-ghi ở Java thay vì một Lua script atomic.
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

## 1. Vấn đề

Giới hạn 10 request/phút cho mỗi API key bằng counter theo phút. Một client gửi 10 request lúc 00:59 và 10 request lúc 01:00: lọt **20 request trong 2 giây**. Bản sửa đọc số token từ Redis, tính trong Java rồi ghi lại: hai instance cùng đọc "còn 1" và cả hai cho qua.

## 2. Ý chính

**Rate limiting** giới hạn số request một chủ thể (API key, user id, IP) gửi trong một khoảng thời gian. Nginx `limit_req` chặn thô theo IP; gateway giới hạn theo gói cước; service giới hạn thao tác đắt (OTP). Từ chối bằng `429` kèm `Retry-After`.

**Token bucket** như vé vào cổng: máy nhả vé đều đặn (`rate`), hộp chứa tối đa `capacity` vé; khách có vé vào ngay, hết vé đứng ngoài. Chỉ lưu **hai số**: token còn lại và lúc nạp gần nhất; request tới thì tính bù theo thời gian đã trôi.

| | Fixed window | Sliding log | Sliding counter | Leaky bucket | Token bucket |
| --- | --- | --- | --- | --- | --- |
| Bộ nhớ / key | 1 số | N timestamp | 2 số | hàng đợi | 2 số |
| Burst ở ranh giới | lọt ×2 | không | ít | không | có, tới `capacity` |
| Request phải chờ | không | không | không | **có** | không |

**Sliding window counter** ước lượng `đếm_phút_này + đếm_phút_trước × phần còn lại của phút trước`: ở giây 18, phút trước 8, phút này 3, ước lượng 3 + 8 × 0,7 = 8,6 < 10 → cho qua.

### 2.1 Chọn thuật toán nào?

| Thuật toán | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Token bucket** | mặc định: ít bộ nhớ, O(1), cho burst có giới hạn | phía sau chỉ chịu tốc độ tuyệt đối đều |
| **Leaky bucket** (hàng đợi xả đều) | gọi API bên thứ ba có hạn mức cứng | không chấp nhận request phải chờ |
| Sliding window counter | cam kết là "N request mỗi phút", chấp nhận sai số ước lượng nhỏ | burst ngắn cũng làm hỏng phía sau |

Thuật toán theo cửa sổ chỉ giới hạn **tổng**: 10 request vẫn có thể đến trong 100 ms đầu.

## 3. Trên Redis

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

Lua chạy atomic vì Redis thực thi lệnh tuần tự. Thư viện Java: **Bucket4j** có backend Redis; Guava, Resilience4j chỉ trong một JVM.

::::deep[Giảm round-trip, ước lượng tải và khi Redis chết]
- **Lấy theo lô**: instance gọi script với `requested = 20`, giữ 20 token trong bộ nhớ, phục vụ 20 request không gọi Redis. Đổi lại giới hạn tổng lệch một chút, nên lô nhỏ so với `capacity`.
- **Hai tầng**: giới hạn cục bộ `limit / N` (Bucket4j trong bộ nhớ) chặn thô, Redis chặn chính xác theo gói.
- **Ước lượng**: ~100 byte/key, 10 triệu key ≈ 1 GB. 200K request/s là 200K lần gọi script, vượt một node (~50–80K lệnh/s): Redis Cluster, key theo API key chia đều slot.
- **Redis chết**: **fail-open** (cho qua) khi giới hạn để công bằng; **fail-closed** (chặn) khi bảo vệ thứ đắt hay nguy hiểm (gửi SMS OTP, chuyển tiền). Kết hợp timeout gọi Redis 5–10 ms, circuit breaker, rơi về giới hạn cục bộ.
- **Multi-region**: mỗi vùng một Redis, chia hạn mức theo vùng; đồng bộ toàn cầu mỗi request quá chậm.
- Header `RateLimit-Limit`, `RateLimit-Remaining` giúp client tự điều tiết; client retry với exponential backoff + jitter, tôn trọng `Retry-After`.
::::

## 4. Làm việc với AI

**Giao cho AI:** Lua script, filter gateway, test nhiều instance cùng gọi một key.

**Tự kiểm:**

- [ ] Đọc, tính, ghi nằm trong một Lua script, không `GET` rồi `SET` từ Java.
- [ ] `now` lấy từ Redis `TIME`, không từ đồng hồ từng máy.
- [ ] Có quyết định fail-open hay fail-closed theo từng loại endpoint, và timeout ngắn khi gọi Redis.
- [ ] Trả `429` kèm `Retry-After`.

## 5. Bài tập

### Bài 1: Thiết kế rate limit cho API nhiều gói

Free 60 request/phút, Pro 1.000/phút, Enterprise 10.000/phút với burst 2.000. 5 triệu API key, peak 150K request/s qua 30 gateway. Chọn thuật toán, tham số, nơi lưu, xử lý khi Redis chậm.

::::deep[Lời giải Bài 1]
- **Token bucket** cho mọi gói. Free: `rate = 1/s`, `capacity = 60`. Pro: `rate ≈ 16,7/s`, `capacity = 1.000`. Enterprise: `rate ≈ 167/s`, `capacity = 2.000`.
- **Lưu**: Redis Cluster, key `rl:{apiKey}`; 5M × ~100 B ≈ 500 MB. 150K lệnh/s → 3–4 master, mỗi master một replica.
- **Giảm tải**: Enterprise lấy token theo lô 50 mỗi instance; Free/Pro gọi script mỗi request.
- **Redis chậm**: timeout 10 ms, circuit breaker mở khi > 50% lỗi trong 10 s, lúc mở dùng Bucket4j cục bộ `limit / 30`. Fail-open cho đọc, fail-closed cho gửi SMS.
::::

### Bài 2: Duyệt limiter "chặn burst"

AI viết sliding window log bằng ZSET, giới hạn 600 request/phút, ghi "chặn được burst, an toàn cho API tìm kiếm chỉ chịu 20 request/giây". Đúng không? Bộ nhớ thế nào với 1 triệu key?

::::deep[Lời giải Bài 2]
- Sai: cửa sổ chỉ giới hạn tổng 600 trong 60 giây; 600 request vẫn có thể đến trong 1 giây, gấp 30 lần sức API tìm kiếm. Cần thêm giới hạn 20 request/giây (token bucket `capacity` nhỏ) hoặc leaky bucket.
- Bộ nhớ: sliding log lưu tới 600 timestamp mỗi key; 1 triệu key hoạt động là tới 600 triệu phần tử ZSET, hàng chục GB. Token bucket chỉ 2 số mỗi key, ~100 MB.
::::

## Tóm tắt

- Fixed window lọt ×2 ở ranh giới; sliding counter ước lượng bằng hai counter.
- Token bucket mặc định: 2 số mỗi key, cho burst tới `capacity`.
- Leaky bucket khi phía sau cần đầu ra tuyệt đối đều.
- Phân tán: Lua script trên Redis, `now` từ Redis `TIME`.
- Quyết định trước fail-open hay fail-closed cho từng endpoint.

Đọc lại: [Phần 1: Cache nhiều tầng và bộ đếm quy mô lớn](/posts/cache-nhieu-tang-va-bo-dem-quy-mo-lon).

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
