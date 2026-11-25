---
title: "Các sự cố cache: avalanche, breakdown, penetration, hot key, big key"
description: "Sáu sự cố làm cache thành điểm yếu thay vì tấm khiên: cache sập, hàng loạt key hết hạn, key nóng hết hạn, key không tồn tại, key quá nóng, value quá to. Nguyên nhân, cách chữa (jitter, single-flight, null caching, Bloom filter, local cache) và chính sách eviction."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [cache-avalanche, cache-stampede, cache-penetration, bloom-filter, hot-key, eviction-policy]
---

> Cụm bài **Cache**: [1. Cache-aside và invalidation](/posts/cache-aside-va-invalidation) · **2. Sự cố cache: avalanche, breakdown, penetration** · [3. Review code distributed lock bằng Redis](/posts/redis-distributed-lock-review)

[Bài 1](/posts/cache-aside-va-invalidation) nói về chuyện cache **sai**; bài này nói về chuyện cache **không đỡ được tải**, nên request đổ thẳng xuống DB và DB sập dù code không có bug. Bạn sẽ nhận ra sáu sự cố, biết cách chữa và chọn được eviction policy. Nên đọc trước bài 1 (cache-aside, TTL); Redis bên trong có ở [cụm bài Redis](/posts/redis-ben-trong-vi-sao-nhanh).

:::summary
- Hit rate 99% nghĩa là DB chỉ được thiết kế cho 1% tải: mất cache là sự cố, không phải chậm đi.
- Avalanche: cache sập hoặc rất nhiều key hết hạn cùng lúc. Chữa: HA, bảo vệ DB (bulkhead, circuit breaker), TTL có jitter.
- Breakdown: **một** key nóng hết hạn, hàng nghìn request cùng nạp lại. Chữa: refresh nền, mutex, single-flight.
- Penetration: key không có ở cả cache lẫn DB. Chữa: cache giá trị rỗng TTL ngắn, validate, Bloom filter.
- Hot key: thêm node không giúp vì một key luôn nằm trên một node. Chữa: local cache, nhân bản key.
- Big key: chia nhỏ, nén, xoá bằng `UNLINK`. Redis thuần cache dùng `allkeys-lru`/`allkeys-lfu`.
- Bẫy số 1: `@Cacheable(sync = true)` chỉ chống stampede trong một JVM, và `disableCachingNullValues()` mở cửa cho penetration.

**Hình dung:** cache là con đê, DB là cánh đồng phía sau chỉ chịu được một vũng nước. Đê vỡ, rò một lỗ, hay bị đục xuyên, cánh đồng đều ngập.
:::

::::sheet
### Vì sao sự cố cache nguy hiểm
Hit rate 99% nghĩa là DB chỉ được thiết kế cho 1% tải: mất cache là **sự cố**, không phải chậm đi. Ba kiểu kinh điển khác nhau ở số key bị ảnh hưởng.

| Sự cố | Chuyện gì xảy ra |
| --- | --- |
| Avalanche | Cache sập hoặc rất nhiều key cùng hết hạn |
| Breakdown | Một key nóng hết hạn |
| Penetration | Key không có ở cả cache lẫn DB |

### Avalanche và TTL có jitter
Cache chết thì cần HA và **bảo vệ DB** (bulkhead, circuit breaker). Một triệu key cùng `TTL = 3600` thì cùng biến mất lúc 01:00; **jitter** rải thời điểm hết hạn.

```java
ttlWithJitter(600, 0.1)
// -> [644, 623, 553, 645, 651]
// hết hạn rải trong 540–660 giây
```

### Breakdown: chỉ một request nạp
Key nóng hết hạn, hàng nghìn request cùng miss và cùng chạy query (**stampede**). Đo trên Caffeine: 100 thread tự check-then-put gọi DB 100 lần, `cache.get(key, loader)` gọi 1 lần.

```mermaid
flowchart TD
  A{"Key nóng hết hạn"} -->|"Biết trước key"| B["Refresh nền, không TTL"]
  A -->|"Toàn cluster"| C["Mutex trên Redis"]
  A -->|"Trong một JVM"| D["Single-flight Caffeine"]
  A -->|"Không khoá"| E["XFetch nạp sớm"]
```

### Penetration và Bloom filter
Id không tồn tại thì cache-aside không bao giờ nạp, lần nào cũng xuống DB. **Bloom filter** trả lời "chắc chắn không có" hoặc "có thể có": 1 triệu id, 1% sai chỉ tốn 1,14 MB.

- Validate id sai định dạng ngay ở API
- Bloom filter chặn id ngẫu nhiên
- Cache giá trị rỗng TTL 30–60 giây đỡ phần lọt

### Hot key, big key, hết bộ nhớ
Một key luôn nằm trên một node, nên **hot key** làm node đó quá tải và thêm node không giúp. **Big key** vài MB chặn Redis vì Redis chạy lệnh trên một thread.

| Vấn đề | Cách chữa |
| --- | --- |
| Hot key | Local cache TTL ngắn, nhân bản key |
| Big key | Chia nhỏ, nén, xoá bằng `UNLINK` |
| Đạt `maxmemory` | `allkeys-lru` hoặc `allkeys-lfu` |

### Ghi nhớ
- Cache khởi động lại rỗng có thể giết DB lần hai.
- Hash chia đều key, không chia đều tải: hot key vẫn dồn.
- Bloom filter không có false negative, không xoá được phần tử.
- Mặc định `noeviction` từ chối ghi khi đầy.
### Điểm phỏng vấn
- Avalanche, breakdown, penetration khác gì? → Nhiều key, một key nóng, key không tồn tại.
- Key nóng hết hạn làm DB quá tải? → Single-flight luôn bật, thêm refresh nền hoặc mutex.
- Cache null có nhược điểm gì? → Mỗi id rác chiếm một key.
### Lỗi thường gặp
- Tin `@Cacheable(sync = true)` chống stampede giữa các instance.
- `disableCachingNullValues()` mở cửa cho penetration.
- `volatile-*` với key không có TTL dẫn đến lỗi OOM.
::::

::::lab
**Nhiệm vụ:** Bảo vệ `GET /accounts/{id}/balance` của MiniWallet (Phase 2) khỏi breakdown, avalanche và penetration.

**Tự viết:** single-flight, jitter, cache `NOT_FOUND` trong `BalanceQueryService` · **Được nhờ agent:** bộ đếm query, khung test đồng thời.

1. Đếm số query DB; thêm `pg_sleep(0.1)` vào query số dư để giả lập query nặng.
2. Xoá key `balance:v1:1`, bắn 200 `GET /accounts/1/balance` đồng thời, in số query và thời gian.
3. Thêm single-flight: mỗi key một request nạp DB, request khác chờ kết quả đó. Chạy lại bước 2.
4. Đổi TTL thành 60 giây ±10%; ghi 1000 key rồi in TTL nhỏ nhất, lớn nhất.
5. Gọi 100 lần `GET /accounts/999/balance`, đếm query; cache `NOT_FOUND` 30 giây rồi đếm lại.

### Kết quả phải thấy
```text
no single-flight : 200 concurrent GET -> {200=200} | DB queries = 200 | 2235 ms
single-flight    : 200 concurrent GET -> {200=200} | DB queries = 1 | 196 ms
no jitter : 1000 keys, TTL min = 59 s, max = 60 s, distinct expiry seconds = 2, busiest second = 953 keys
jitter    : 1000 keys, TTL min = 54 s, max = 66 s, distinct expiry seconds = 13, busiest second = 98 keys
no null caching : 100 GET /accounts/999/balance -> {404=100} | DB queries = 100
cache NOT_FOUND : 100 GET /accounts/999/balance -> {404=100} | DB queries = 1 | ttl = 29 s
```

### Thử phá
Tạo 4 `BalanceQueryService` (giả lập 4 instance) chung Redis và DB, chia 200 request cho chúng: DB nhận 4 query. Single-flight trong bộ nhớ chỉ gộp trong một JVM; cả cluster cần mutex trên Redis.

### Agent hỏi lại bạn
- Request nạp DB treo 30 giây thì 199 request đang chờ ra sao?
- Id ngẫu nhiên thì cache `NOT_FOUND` còn giúp không, Bloom filter thêm gì?
- Tài khoản 999 vừa được mở sau khi `NOT_FOUND` vào cache thì sao?
::::

## 1. Cache avalanche: cache sập khi đang tải cao

**Ý chính:** cache chết lúc tải cao thì DB thiết kế cho 1–5% tải nhận 100% và sập theo.

```mermaid
flowchart LR
  U[10.000 req/s] --> App
  App -->|GET| R[(Redis cluster)]
  R -.-x|down| App
  App ==>|10.000 query/s<br/>thay vì 100| DB[(Database)]
  DB -.-> X[connection pool cạn,<br/>timeout, sập]
```

| Lớp | Cách làm |
| --- | --- |
| Cache có HA | Redis Sentinel hoặc Redis Cluster: node chết chỉ mất một phần keyspace hoặc vài giây failover |
| Bảo vệ DB | Rate limit, **bulkhead** giới hạn query cache-miss, **circuit breaker** quanh Redis |
| Phục hồi cache | Persistence (RDB, AOF), **warm-up** key nóng, local cache L1 |

:::pitfall[Cache khởi động lại rỗng có thể giết DB lần hai]{level=senior}
Mở traffic ngay sau khi Redis khởi động lại: hit rate 0%, DB vừa hồi phục sập lần nữa. Nạp RDB/AOF, warm-up, rồi mở traffic từ từ.
:::

::::deep[Nguyên nhân, chi tiết từng lớp và quy trình mở lại traffic]
- Nguyên nhân: node chết, sai config, mạng phân mảnh. Pool DB cạn, request timeout, client retry làm tải tăng thêm. Cache sống lại thì **rỗng**, nên DB vẫn bị dội đến khi cache nạp lại.
- HA (high availability, vẫn chạy khi một node chết): Sentinel là primary + replica, tự failover; Cluster là shard + replica.
- Bulkhead là vách ngăn: giới hạn query cache-miss đồng thời xuống DB. Circuit breaker: Redis đang lỗi thì báo lỗi ngay, không chờ timeout. Phần không quan trọng thì degrade (lỗi nhanh hoặc dữ liệu mặc định).
- RDB snapshot, AOF để node khởi động lại có sẵn dữ liệu; warm-up là nạp sẵn key nóng trước khi mở traffic; local cache L1 đỡ phần nóng nhất lúc Redis vắng mặt.
- Mở lại traffic: lấy danh sách key nóng từ metric hoặc log truy cập; mở từ từ (canary, tăng dần phần trăm) trong khi bulkhead giới hạn query cache-miss xuống DB.
- Ai điều phối, báo tin thế nào và giảm thiệt hại ra sao trước khi tìm gốc có ở [bài xử lý sự cố và postmortem](/posts/xu-ly-su-co-va-postmortem).
::::

## 2. Cache avalanche: hàng loạt key hết hạn cùng lúc

**Ý chính:** chỉ cần rất nhiều key hết hạn cùng một giây; **jitter** cộng độ lệch ngẫu nhiên vào TTL để hết hạn trải đều.

Ví dụ: warm-up 1 triệu key lúc 00:00 với cùng `TTL = 3600`, đúng 01:00 cả triệu key cùng biến mất.

```java
static long ttlWithJitter(long baseSeconds, double jitterRatio) {
    long spread = (long) (baseSeconds * jitterRatio);
    return baseSeconds + ThreadLocalRandom.current().nextLong(-spread, spread + 1);
}
// ttlWithJitter(600, 0.1) -> [644, 623, 553, 645, 651]: hết hạn rải trong 540–660 giây
```

::::deep[Jitter với Spring Cache trên Redis: `TtlFunction` và bẫy `sync = true`]
Một nguồn khác: deploy xoá cache, mọi key nạp lại trong vài phút, rồi hết hạn cùng nhau mãi về sau.

Từ Spring Data Redis 3.2, có thể tính TTL theo từng entry bằng `TtlFunction`:

```java
RedisCacheConfiguration.defaultCacheConfig()
    .entryTtl((key, value) -> value == null
        ? Duration.ofSeconds(30)                                        // entry rỗng: ngắn
        : Duration.ofSeconds(600 + ThreadLocalRandom.current().nextLong(-60, 61)));  // 10 phút ± 10%
```

:::pitfall[`TtlFunction` nhận `value = null` khi dùng `@Cacheable(sync = true)` trên Redis]{level=senior}
Trong Spring Data Redis 3.4, `RedisCache.put` truyền value thật vào `TtlFunction`, nhưng đường `get(key, valueLoader)` mà `@Cacheable(sync = true)` dùng lại truyền `null`. Hàm TTL dựa vào value ("null thì TTL ngắn") sẽ cho mọi entry nạp qua `sync = true` TTL của nhánh null. Jitter thuần không bị ảnh hưởng. Viết test cho đúng phiên bản bạn dùng trước khi dựa vào hành vi này.
:::
::::

## 3. Cache breakdown: key nóng hết hạn

**Ý chính:** **một** key nóng hết hạn, hàng nghìn request cùng miss và **cùng** nạp lại (cache stampede); để chỉ một request nạp, hoặc đừng cho key hết hạn.

Đo trên Caffeine, 100 virtual thread cùng miss một key, loader giả lập query 200 ms:

```
naive check-then-put, 100 threads: DB calls = 100
cache.get(key, loader), 100 threads: DB calls = 1
```

| Cách | Làm gì | Cái giá |
| --- | --- | --- |
| (a) Không TTL, refresh nền | Job ghi đè key nóng trước khi cũ, không bao giờ miss | Phải biết trước key nào nóng |
| (b) Mutex trên Redis | `SET lock:key token NX PX 3000`, ai lấy được thì nạp | Người khác chờ hoặc nhận dữ liệu cũ |
| (c) Single-flight trong JVM | `cache.get(key, loader)` của Caffeine: một loader mỗi key | Theo instance: 50 pod là 50 lần nạp |
| (d) XFetch | Request tự "tung xúc xắc" nạp sớm khi gần hết hạn | Lưu `delta` và thời điểm hết hạn cạnh value |

```mermaid
flowchart LR
  Job[Background job<br/>mỗi 30 giây] -->|đọc| DB[(DB)]
  Job -->|SET ghi đè| R[(Redis<br/>key nóng, không TTL)]
  App[App: cache-aside] -->|GET| R
  App -->|write-around| DB
```

:::tradeoff[Refresh nền, mutex, single-flight hay hết hạn sớm theo xác suất]{level=senior}
Thường kết hợp: single-flight luôn bật, cộng refresh nền hoặc mutex cho vài key thật sự nóng.
:::

:::pitfall[`@Cacheable(sync = true)` không chống stampede giữa các instance]{level=senior}
Với Caffeine nó chỉ single-flight trong một JVM; với `RedisCacheManager` nó không khoá theo key. Key nóng trên nhiều pod: tự làm mutex theo key hoặc refresh nền.
:::

::::deep[Chi tiết bốn cách, single-flight tự viết, XFetch và sync = true]
- Key nóng: trang chủ, sản phẩm flash sale, config. Query 200 ms nhân 2.000 bản là đủ làm DB quá tải. Tên khác: **thundering herd** (đàn request cùng lao vào một chỗ).
- (a) hợp tập key nóng nhỏ, ổn định (trang chủ, config); tốn một job. Key không hết hạn (hoặc TTL rất dài).
- (b) chặn trên **toàn cluster**; người không lấy được khoá chờ ngắn rồi đọc lại hoặc trả giá trị cũ; mỗi miss thêm một round-trip lấy khoá. Cách viết khoá đúng ở [bài 3](/posts/redis-distributed-lock-review).
- (c) Caffeine `get(key, loader)` gộp các miss đồng thời trên cùng key trong một instance thành **một** lần nạp; không cần hạ tầng, gần như miễn phí; `refreshAfterWrite` nạp lại bất đồng bộ trong khi vẫn trả giá trị cũ (stale-while-revalidate: trả bản cũ, làm mới ở nền).
- (d) không khoá, không chờ; xác suất tăng dần khi gần hết hạn, nên thường chỉ vài request nạp sớm.
- `sync = true` chỉ nghĩa là "gọi `cache.get(key, loader)`"; chống stampede hay không là việc của cache bên dưới. `RedisCacheManager` (Spring Data Redis 3.x): writer mặc định (non-locking) không đồng bộ gì; writer có khoá (`RedisCacheWriter.lockingRedisCacheWriter`) khoá theo **tên cache** (`<cacheName>~lock`), tuần tự hoá mọi lần ghi vào cache đó chứ không theo key.

Single-flight: các thread khác chờ chung một `CompletableFuture`.

```java
final class SingleFlight<K, V> {
    private final ConcurrentHashMap<K, CompletableFuture<V>> inFlight = new ConcurrentHashMap<>();

    V load(K key, Supplier<V> loader) {
        var mine = new CompletableFuture<V>();
        var existing = inFlight.putIfAbsent(key, mine);
        if (existing != null) return existing.join();      // có người đang nạp: chờ kết quả đó
        try {
            V v = loader.get();
            mine.complete(v);
            return v;
        } catch (RuntimeException e) {
            mine.completeExceptionally(e);                   // người chờ cũng nhận lỗi, không treo
            throw e;
        } finally {
            inFlight.remove(key, mine);
        }
    }
}
// 200 virtual thread cùng miss "product:1" -> loads = 1
```

XFetch: request nạp lại sớm nếu `now − delta × beta × ln(random()) ≥ expiry`, với `delta` là thời gian nạp lần trước. Vì `ln(random())` âm, vế trái lớn hơn `now` một lượng ngẫu nhiên, càng gần `expiry` càng dễ vượt.
::::

## 4. Cache penetration: key không tồn tại

**Ý chính:** thứ không có ở cả cache lẫn DB thì cache-aside không bao giờ nạp, lần nào cũng xuyên xuống DB.

Ví dụ: `GET /products/-1`, id ngẫu nhiên do bot sinh, sản phẩm đã xoá.

| Cách | Làm gì | Cái giá |
| --- | --- | --- |
| Validate | Từ chối id sai định dạng, âm, vượt khoảng ngay ở API | Chỉ chặn rác rõ ràng |
| Cache giá trị rỗng | Ghi `""`, `0`, `NullValue` với **TTL ngắn** (30–60 giây) | Mỗi id rác chiếm một key |
| Bloom filter | "**Chắc chắn không có**" thì trả 404 luôn; 1 triệu id, 1% sai: ~1,14 MB | Không xoá được, ~1% rác vẫn lọt |

:::tradeoff[Cache giá trị rỗng hay Bloom filter]{level=senior}
Thường dùng cả ba: validate chặn rác rõ ràng, Bloom filter chặn id ngẫu nhiên, cache rỗng TTL ngắn đỡ phần lọt.
:::

:::pitfall[`disableCachingNullValues()` mở cửa cho penetration]{level=senior}
Kèm `unless = "#result == null"` thì **mọi id không tồn tại đều xuống DB mỗi lần**; cho cache null TTL ngắn hoặc chặn bằng Bloom filter.
:::

::::deep[Bloom filter: công thức, số đo, và chi tiết hai cách chữa]
- Gửi id ngẫu nhiên là đi xuyên qua cache, vì thế gọi là "penetration". Validate cả chữ ký không hợp lệ, trước khi chạm cache.
- Cache rỗng TTL ngắn để không chiếm bộ nhớ lâu và bản ghi tạo sau sớm được thấy. Nhưng 10 triệu id khác nhau là 10 triệu key rác, và id đầu tiên mỗi loại vẫn xuống DB.
- Bloom filter là cấu trúc xác suất (mảng bit + k hàm băm), không có false negative, có false positive theo tỉ lệ chọn trước, đặt trước cache. Nó chặn cả tập id ngẫu nhiên với bộ nhớ cố định, nhưng phải nạp đủ từ DB, cập nhật khi thêm bản ghi, **không xoá được** phần tử (cần counting Bloom filter hoặc định kỳ xây lại).
- `disableCachingNullValues()` hay gặp trong cấu hình mẫu `RedisCacheConfiguration...disableCachingNullValues()`: method `@Cacheable` trả `null` làm `RedisCache.put` ném `IllegalArgumentException` ("does not allow 'null' values"), nên người ta thêm `unless`. Endpoint nhận id tuỳ ý: cho cache null (Spring lưu sentinel `NullValue`) TTL ngắn, hoặc chặn bằng Bloom filter/validate.

Với `n` phần tử và tỉ lệ false positive `p`: số bit `m = −n·ln p / (ln 2)²`, số hàm băm `k = (m/n)·ln 2`. Mình cài một Bloom filter đơn giản bằng `BitSet` với 1 triệu id và `p = 1%`, rồi thử 1 triệu id không tồn tại:

```
bloom m=9585059 bits (1.14 MB), k=7, false positive rate=0.0101, no false negatives=true
```

1,14 MB cho 1 triệu id: rẻ hơn nhiều so với cache 1 triệu key rỗng. Trên Redis, module RedisBloom (`BF.RESERVE`, `BF.ADD`, `BF.EXISTS`) có sẵn trong Redis Stack và Redis 8; trong JVM có Guava `BloomFilter`. Một chỗ áp dụng điển hình: chặn bot quét mã ngẫu nhiên trong [Thiết kế URL shortener](/posts/thiet-ke-url-shortener), với Bloom filter chứa mọi mã đã cấp.
::::

## 5. Hot key: vài key dồn vào một node

**Ý chính:** mỗi key nằm trên đúng một node, nên key nóng làm một node quá tải và thêm node không giúp.

Cluster chia key vào 16.384 slot (`CRC16(key) mod 16384`); `product:34` và `product:88` nhận 80% traffic cùng ở node 1.

```mermaid
flowchart LR
  App -->|80% traffic| N1[Node 1<br/>product:34, product:88]
  App -->|10%| N2[Node 2]
  App -->|10%| N3[Node 3]
```

| Cách chữa | Làm gì | Cái giá |
| --- | --- | --- |
| Local cache | Caffeine ở từng instance, TTL 1–5 giây | Dữ liệu cũ vài giây |
| Nhân bản key | `product:34#1` … `product:34#N` rơi vào slot khác nhau, đọc suffix ngẫu nhiên | Invalidate phải xoá **cả N bản** |

::::deep[Đọc từ replica, cách phát hiện hot key, client-side caching của Redis 6]
- Local cache: Redis chỉ nhận vài request/giây mỗi pod cho key đó. Mỗi slot nằm trên một node.
- **Đọc từ replica**: `ReadFrom.REPLICA_PREFERRED` trong Lettuce. Nhiều cấu hình mẫu chọn `ReadFrom.UPSTREAM` (chỉ đọc primary) để tránh dữ liệu trễ, đổi lại không trải được tải đọc.

Phát hiện: `redis-cli --hotkeys` (cần policy LFU) hoặc metric phía client theo key; tránh `MONITOR` trên production.

:::til[Redis 6 có client-side caching với thông báo invalidation]{level=senior}
Từ Redis 6, client bật `CLIENT TRACKING` (giao thức RESP3): Redis nhớ client đã đọc key nào và **gửi thông báo invalidation** khi key đó bị sửa. Client giữ bản sao trong bộ nhớ và chỉ xoá khi được báo, nên local cache cho hot key không còn phải chọn giữa TTL dài (cũ) và TTL ngắn (nhiều miss). Lettuce hỗ trợ qua `ClientSideCaching`. Giá: Redis tốn bộ nhớ cho bảng tracking, và khi mất kết nối client phải xoá sạch bản sao.
:::
::::

## 6. Big key: value quá to

**Ý chính:** value vài MB làm chậm mọi lệnh khác, vì Redis chạy lệnh trên một thread.

Đa số value 1–2 KB, nhưng `product:34` chứa 5 MB (review nhúng vào JSON): đọc mất hàng chục ms, 1.000 đọc/giây × 5 MB = 5 GB/s vượt card mạng.

Chữa: **chia nhỏ** (`product:34:reviews:page:1`), **nén** (gzip, zstd, Snappy), file lớn để ở S3 hoặc CDN.

:::pitfall[`DEL` một big key chặn Redis; dùng `UNLINK`]{level=senior}
`DEL` hàng triệu phần tử giải phóng bộ nhớ đồng bộ, chặn Redis hàng trăm ms đến vài giây; `UNLINK` (Redis 4+) giải phóng ở thread nền.
:::

::::deep[Hậu quả khác, cách tìm big key, lazyfree và bảng tổng hợp sáu sự cố]
- **Timeout**: lệnh khác xếp hàng sau lệnh đọc 5 MB.
- **Sửa một phần là ghi lại cả value**: thêm một review là gửi lại 5 MB.
- **Nạp lại chậm** khi bị evict hoặc hết hạn.
- Chia nhỏ còn có thể theo hash field; **chọn đúng kho**: object storage (S3) hoặc CDN, cache chỉ giữ đường dẫn.
- **TTL dài hơn** để ít phải nạp lại.
- **Giới hạn** big key: review code, cảnh báo khi value vượt ngưỡng (ví dụ 100 KB).
- Tìm big key: `redis-cli --bigkeys` (theo số phần tử) và `--memkeys` (theo bộ nhớ, dùng `MEMORY USAGE`); cả hai dùng `SCAN` nên an toàn hơn `KEYS`.
- `DEL` một hash/list chạy trên thread chính; `UNLINK` gỡ key khỏi keyspace ngay. Bật thêm `lazyfree-lazy-eviction`, `lazyfree-lazy-expire`, `lazyfree-lazy-user-del` để eviction, hết hạn và `DEL` cũng giải phóng ở nền (Redis 6.2+ có `lazyfree-lazy-user-flush` cho `FLUSHALL`).

**Bảng tổng hợp sáu sự cố:**

| Sự cố | Điều gì xảy ra | Cách chữa chính |
| --- | --- | --- |
| Avalanche (cache sập) | cả cluster cache chết khi đang tải cao | HA cluster, circuit breaker, rate limit, warm-up |
| Avalanche (hết hạn đồng loạt) | rất nhiều key hết hạn cùng lúc | TTL + jitter |
| Breakdown | một key **nóng** hết hạn, hàng nghìn request cùng miss | không hết hạn + refresh nền, mutex, single-flight |
| Penetration | key không có trong cache **lẫn** DB | cache giá trị rỗng, validate, Bloom filter |
| Hot key | vài key nhận phần lớn traffic, dồn vào một node | nhân bản key, local cache |
| Big key | value vài MB làm timeout và nghẽn mạng | nén, chia nhỏ, chọn kho khác |
::::

## 7. Hết bộ nhớ: chính sách thay thế

**Ý chính:** đạt `maxmemory` thì Redis làm theo `maxmemory-policy`; mặc định `noeviction` từ chối ghi. Redis thuần cache chọn `allkeys-lru` hoặc `allkeys-lfu`.

| Policy | Hành vi |
| --- | --- |
| `noeviction` (mặc định) | từ chối lệnh ghi với lỗi OOM |
| `allkeys-lru` / `volatile-lru` | bỏ key ít được dùng gần đây (trong mọi key / chỉ key có TTL) |
| `allkeys-lfu` / `volatile-lfu` | bỏ key ít được dùng thường xuyên |
| `allkeys-random` / `volatile-random` | bỏ ngẫu nhiên |
| `volatile-ttl` | bỏ key sắp hết hạn nhất |

LRU hợp khi thứ vừa đọc dễ được đọc tiếp; LFU hợp thứ nổi tiếng lâu dài; flash sale thì nạp sẵn allowlist.

:::pitfall[`volatile-*` với key không có TTL dẫn đến lỗi OOM]{level=senior}
`volatile-*` chỉ evict key **có TTL**; phần lớn key không TTL thì mọi lệnh ghi trả `OOM command not allowed`. Tách Redis làm kho dữ liệu ra instance riêng với `noeviction`.
:::

::::deep[LRU/LFU, W-TinyLFU, allowlist và chi tiết bẫy volatile]
- **LRU** (Least Recently Used, bỏ thứ lâu nhất chưa đọc). **LFU** (Least Frequently Used, bỏ thứ ít được đọc nhất): hợp như tweet hot, không bị một lần quét dữ liệu cũ đẩy ra.
- **W-TinyLFU** (Caffeine): kết hợp hai cái trên, hit rate thường gần tối ưu.
- **Allowlist nạp sẵn** (flash sale): nạp trước danh sách sản phẩm, không TTL, không bị evict, thay vì hy vọng LRU đoán đúng.
- Redis làm **LRU xấp xỉ**: lấy mẫu `maxmemory-samples` (mặc định 5) key rồi bỏ cái cũ nhất, không giữ danh sách liên kết toàn cục.
- LFU của Redis dùng bộ đếm logarit 8 bit có suy giảm theo thời gian (`lfu-decay-time`), để thứ từng nóng không ở mãi.
- **W-TinyLFU** của Caffeine: một cửa sổ LRU nhỏ cho key mới, một vùng chính chia probation/protected, và một bộ đếm tần suất dạng sketch quyết định key mới có được **nhận vào** hay không. Nhờ vậy một đợt quét không làm trôi key nóng.
- Allowlist nạp sẵn nên để ở instance/DB riêng hoặc local cache, để không bị eviction của cache chung đụng tới.
- Bẫy `volatile-*`: key không TTL thường là session quên `EX`, key nóng "không hết hạn". Redis không có gì để bỏ, hành xử như `noeviction`: cache-aside không nạp được, hit rate sụp. Redis thuần cache dùng `allkeys-lru`/`allkeys-lfu`; Redis làm kho dữ liệu (session, khoá, hàng đợi) tách riêng.
::::

## Bài tập

Bài tập local cache (sân bay với Caffeine) nằm ở [bài 3](/posts/redis-distributed-lock-review#bài-tập), kèm phần review lời giải mẫu.

### Bài 1: trang sản phẩm flash sale

Đề: 20h tối nay mở bán 50 sản phẩm, dự kiến 30.000 req/s vào trang chi tiết của chúng, DB chịu tối đa 2.000 query/s. Thiết kế cache để DB không sập.

::::deep[Lời giải Bài 1: allowlist, local cache, single-flight, bulkhead]
- **Allowlist nạp sẵn**: 19h50 job nạp 50 sản phẩm vào Redis, **không TTL**; giá/tồn kho hiển thị được job ghi đè mỗi 5 giây (refresh nền), nên không bao giờ có breakdown.
- **Hot key**: 50 key × 30.000 req/s dồn vào vài node; thêm **local cache** Caffeine TTL 2 giây ở từng pod. 40 pod × 50 key × 0,5 lần/giây = 1.000 lượt đọc Redis mỗi giây, thay vì 30.000.
- **Stampede**: `cache.get(key, loader)` trong Caffeine để mỗi pod chỉ một lần nạp mỗi key.
- **Penetration**: validate id thuộc allowlist, id khác trả 404 không chạm DB.
- **Avalanche**: các trang khác dùng TTL có jitter; bulkhead giới hạn query cache-miss đồng thời xuống DB, ví dụ 50.
- Trừ tồn kho không dựa vào cache: `UPDATE ... WHERE stock > 0` hoặc `DECR` nguyên tử, xem [transaction và locking](/posts/transaction-isolation-locking).
::::

### Bài 2: tính kích thước Bloom filter

Đề: có 50 triệu user id, muốn chặn id không tồn tại với false positive 0,1%. Bloom filter tốn bao nhiêu bộ nhớ, bao nhiêu hàm băm?

::::deep[Lời giải Bài 2: ~90 MB, 10 hàm băm]
`m = −n·ln p / (ln 2)² = 50·10⁶ × 6,908 / 0,4805 ≈ 719 triệu bit ≈ 90 MB`; `k = (m/n)·ln 2 ≈ 14,4 × 0,693 ≈ 10`. Mỗi lần thêm user mới phải `BF.ADD`; user bị xoá vẫn "có thể có" cho đến lần xây lại định kỳ. So với cache null: 90 MB cố định, chặn được cả 10 triệu id ngẫu nhiên khác nhau.
::::

## Ghi nhớ

- [ ] Phân biệt avalanche (nhiều key), breakdown (một key nóng), penetration (key không tồn tại).
- [ ] Cache khởi động lại rỗng: warm-up và mở traffic từ từ, kẻo DB sập lần hai.
- [ ] TTL luôn có jitter.
- [ ] Single-flight luôn bật; `@Cacheable(sync = true)` không đủ trên nhiều pod.
- [ ] Thêm node không chữa hot key: dùng local cache hoặc nhân bản key.
- [ ] Redis thuần cache dùng `allkeys-lru`/`allkeys-lfu`, coi chừng `volatile-*` với key không TTL.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| cache avalanche | /kæʃ ˈævəlɑːnʃ/ | cache sập hoặc nhiều key hết hạn cùng lúc | "A warm-up job with a fixed TTL caused a cache avalanche every hour." |
| cache stampede | /kæʃ stæmˈpiːd/ | nhiều request cùng nạp lại một key | "Single-flight loading turned a stampede of 200 loads into one." |
| thundering herd | /ˈθʌndərɪŋ hɜːd/ | đàn request cùng lao vào một tài nguyên | "Leases protect the database from a thundering herd on hot keys." |
| cache penetration | /kæʃ ˌpenɪˈtreɪʃn/ | request cho key không tồn tại xuyên xuống DB | "Random ids from a bot were a classic cache penetration attack." |
| jitter | /ˈdʒɪtə/ | độ lệch ngẫu nhiên | "We add ten percent jitter to every TTL so keys don't expire together." |
| Bloom filter | /bluːm ˈfɪltə/ | cấu trúc xác suất kiểm tra thành viên | "A Bloom filter tells us an id definitely doesn't exist." |
| false positive | /fɔːls ˈpɒzətɪv/ | báo có trong khi không có | "At one percent false positives, the filter needs about ten bits per id." |
| hot key | /hɒt kiː/ | key nhận rất nhiều traffic | "Adding nodes didn't help, because a hot key lives on a single node." |
| eviction policy | /ɪˈvɪkʃn ˈpɒləsi/ | chính sách loại bỏ khi đầy bộ nhớ | "For a pure cache we use allkeys-lfu as the eviction policy." |
| bulkhead | /ˈbʌlkhed/ | vách ngăn giới hạn tài nguyên | "A bulkhead caps concurrent cache-miss queries to the database." |
