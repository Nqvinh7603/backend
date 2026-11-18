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

[Bài 1](/posts/cache-aside-va-invalidation) nói về chuyện cache **sai**. Bài này nói về chuyện cache **không đỡ được tải**: lượng request lẽ ra cache hấp thụ lại đổ thẳng xuống database, và DB sập dù code không có bug. Hit rate 99% nghĩa là DB chỉ được thiết kế cho 1% tải, nên hệ thống càng dựa vào cache, sự cố càng nặng.

Cách Redis lưu dữ liệu, xoá key hết hạn, persistence, replication và Cluster được giải thích ở [cụm bài Redis](/posts/redis-ben-trong-vi-sao-nhanh).

Nên đọc trước: bài 1 của cụm, đặc biệt phần cache-aside và TTL.

| Sự cố | Điều gì xảy ra | Cách chữa chính |
| --- | --- | --- |
| Avalanche (cache sập) | cả cluster cache chết khi đang tải cao | HA cluster, circuit breaker, rate limit, warm-up |
| Avalanche (hết hạn đồng loạt) | rất nhiều key hết hạn cùng lúc | TTL + jitter |
| Breakdown | một key **nóng** hết hạn, hàng nghìn request cùng miss | không hết hạn + refresh nền, mutex, single-flight |
| Penetration | key không có trong cache **lẫn** DB | cache giá trị rỗng, validate, Bloom filter |
| Hot key | vài key nhận phần lớn traffic, dồn vào một node | nhân bản key, local cache |
| Big key | value vài MB làm timeout và nghẽn mạng | nén, chia nhỏ, chọn kho khác |

## 1. Cache avalanche: cache sập khi đang tải cao

Cache không phục vụ được (node chết, sai config, mạng phân mảnh) đúng lúc tải cao. Với cache-aside, DB được thiết kế cho 1–5% tải nay nhận 100%: pool cạn, timeout, client retry làm tải tăng thêm, DB sập. Khi cache sống lại, nó **rỗng**, nên DB tiếp tục bị dội cho đến khi cache được nạp lại.

```mermaid
flowchart LR
  U[10.000 req/s] --> App
  App -->|GET| R[(Redis cluster)]
  R -.-x|down| App
  App ==>|10.000 query/s<br/>thay vì 100| DB[(Database)]
  DB -.-> X[connection pool cạn,<br/>timeout, sập]
```

Cách chữa:

- **Cache có HA**: Redis Sentinel (primary + replica, tự failover) hoặc Redis Cluster (shard + replica mỗi shard). Một node chết chỉ mất một phần keyspace hoặc vài giây failover, không mất cả cache.
- **Bảo vệ DB**: rate limit hoặc bulkhead trước DB (giới hạn số query đồng thời từ đường cache-miss), **circuit breaker** quanh lời gọi Redis (đang lỗi thì không chờ timeout từng request), và trả lỗi nhanh hoặc dữ liệu mặc định cho phần không quan trọng (degrade) thay vì để mọi thứ chết theo.
- **Phục hồi cache**: bật persistence (RDB snapshot, AOF) để node khởi động lại có sẵn dữ liệu; **warm-up** các key nóng trước khi mở traffic; nhiều tầng cache (local cache L1 đỡ phần nóng nhất trong lúc Redis vắng mặt).

:::pitfall[Cache khởi động lại rỗng có thể giết DB lần hai]{level=senior}
Sau sự cố, đội vận hành khởi động lại Redis và mở traffic ngay. Cache rỗng nên hit rate là 0%, toàn bộ tải dội xuống DB vừa mới hồi phục, và DB sập lần nữa. Trước khi mở lại: nạp lại từ RDB/AOF, chạy job warm-up cho các key nóng (lấy danh sách từ metric hoặc log truy cập), và mở traffic từ từ (canary, tăng dần phần trăm) trong khi bulkhead giới hạn số query cache-miss đồng thời xuống DB.
:::

## 2. Cache avalanche: hàng loạt key hết hạn cùng lúc

Dạng thứ hai không cần cache chết: **rất nhiều key hết hạn cùng một thời điểm**. Nguyên nhân thường gặp: một job warm-up nạp 1 triệu key lúc 00:00 với cùng `TTL = 3600`, nên đúng 01:00 cả triệu key cùng biến mất và lượt đọc của chúng cùng đổ xuống DB. Hoặc một đợt deploy xoá cache rồi mọi key được nạp lại trong vài phút, và hết hạn cùng nhau mãi về sau.

Cách chữa: **trải đều thời điểm hết hạn** bằng jitter ngẫu nhiên quanh TTL gốc.

```java
static long ttlWithJitter(long baseSeconds, double jitterRatio) {
    long spread = (long) (baseSeconds * jitterRatio);
    return baseSeconds + ThreadLocalRandom.current().nextLong(-spread, spread + 1);
}
// ttlWithJitter(600, 0.1) -> [644, 623, 553, 645, 651]: hết hạn rải trong 540–660 giây
```

Với Spring Cache trên Redis, từ Spring Data Redis 3.2 có thể tính TTL theo từng entry bằng `TtlFunction`:

```java
RedisCacheConfiguration.defaultCacheConfig()
    .entryTtl((key, value) -> value == null
        ? Duration.ofSeconds(30)                                        // entry rỗng: ngắn
        : Duration.ofSeconds(600 + ThreadLocalRandom.current().nextLong(-60, 61)));  // 10 phút ± 10%
```

:::pitfall[`TtlFunction` nhận `value = null` khi dùng `@Cacheable(sync = true)` trên Redis]{level=senior}
Trong Spring Data Redis 3.4, `RedisCache.put` truyền value thật vào `TtlFunction`, nhưng đường `get(key, valueLoader)` mà `@Cacheable(sync = true)` dùng lại truyền `null`. Hàm TTL dựa vào value ("null thì TTL ngắn") sẽ cho mọi entry nạp qua `sync = true` TTL của nhánh null. Jitter thuần không bị ảnh hưởng. Viết test cho đúng phiên bản bạn dùng trước khi dựa vào hành vi này.
:::

## 3. Cache breakdown: key nóng hết hạn

Khác avalanche ở quy mô: chỉ **một** key, nhưng là key **nóng** (trang chủ, sản phẩm đang flash sale, config dùng ở mọi request). Lúc nó hết hạn, hàng nghìn request đang đọc nó cùng miss trong cùng một mili giây, và **cùng** chạy query nạp lại. Một query nặng 200 ms nhân 2.000 bản là đủ làm DB quá tải. Hiện tượng này còn gọi là **cache stampede** hay **thundering herd** (trên một key).

Mình đo trên một cache Caffeine với 100 virtual thread cùng miss một key, loader giả lập query 200 ms:

```
naive check-then-put, 100 threads: DB calls = 100
cache.get(key, loader), 100 threads: DB calls = 1
```

Cách chữa:

**(a) Không đặt hết hạn cho dữ liệu nóng, refresh ở nền.** Key nóng không có TTL (hoặc TTL rất dài); một job định kỳ đọc DB và ghi đè giá trị mới **trước khi** nó cũ. Request không bao giờ thấy miss.

```mermaid
flowchart LR
  Job[Background job<br/>mỗi 30 giây] -->|đọc| DB[(DB)]
  Job -->|SET ghi đè| R[(Redis<br/>key nóng, không TTL)]
  App[App: cache-aside] -->|GET| R
  App -->|write-around| DB
```

**(b) Mutex: chỉ một request được nạp lại.** Request miss thử lấy khoá `SET lock:key token NX PX 3000`. Ai lấy được thì đọc DB và nạp; những request khác chờ ngắn rồi đọc lại cache, hoặc trả giá trị cũ nếu có (xem cách viết khoá đúng ở [bài 3](/posts/redis-distributed-lock-review)).

**(c) Single-flight trong JVM.** Gộp các lần miss đồng thời trên cùng key trong một instance thành **một** lần nạp, các thread khác chờ chung một `CompletableFuture`:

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

Caffeine làm sẵn việc này: `cache.get(key, loader)` đảm bảo mỗi key chỉ một loader chạy tại một thời điểm, và `refreshAfterWrite` nạp lại bất đồng bộ trong khi vẫn trả giá trị cũ cho request (stale-while-revalidate).

**(d) Hết hạn sớm theo xác suất.** Thuật toán *XFetch*: request nạp lại sớm nếu `now − delta × beta × ln(random()) ≥ expiry` (`delta` là thời gian nạp lần trước), nên xác suất tăng dần khi gần hết hạn và thường chỉ vài request nạp, không cần khoá.

:::tradeoff[Refresh nền, mutex, single-flight hay hết hạn sớm theo xác suất]{level=senior}
- **Không TTL + refresh nền**: request không bao giờ miss; tốn một job và phải biết trước key nào nóng. Hợp cho tập key nóng nhỏ, ổn định (trang chủ, config).
- **Mutex trên Redis**: chặn được trên **toàn cluster**, chỉ một lần nạp; nhưng request khác phải chờ hoặc nhận dữ liệu cũ, và thêm một round-trip lấy khoá cho mỗi lần miss.
- **Single-flight trong JVM** (Caffeine `get(key, loader)`): không cần hạ tầng, gần như miễn phí; nhưng giới hạn theo instance, 50 pod vẫn là 50 lần nạp.
- **XFetch**: không khoá, không chờ; vài request nạp sớm, cần lưu `delta` và thời điểm hết hạn cạnh value.
- Thường kết hợp: single-flight trong JVM luôn bật, cộng refresh nền hoặc mutex cho vài key thật sự nóng.
:::

:::pitfall[`@Cacheable(sync = true)` không chống stampede giữa các instance]{level=senior}
`sync = true` chỉ nói "gọi `cache.get(key, loader)`"; chống stampede được hay không là việc của cache bên dưới. Với Caffeine, đó là single-flight theo key, nhưng chỉ trong một JVM. Với `RedisCacheManager` trong Spring Data Redis 3.x, writer mặc định (non-locking) không đồng bộ gì cả, nên nhiều request vẫn cùng nạp; writer có khoá (`RedisCacheWriter.lockingRedisCacheWriter`) thì khoá theo **tên cache** (`<cacheName>~lock`), tức là mọi lần ghi vào cache đó bị tuần tự hoá, không phải theo từng key. Với key nóng trên nhiều pod, hãy tự làm mutex theo key hoặc refresh nền.
:::

## 4. Cache penetration: key không tồn tại

Request hỏi một thứ **không có** trong cache lẫn DB: `GET /products/-1`, id ngẫu nhiên do bot sinh ra, hoặc sản phẩm đã xoá. Cache-aside chỉ nạp khi DB có kết quả, nên mỗi request đều miss cache, xuống DB, không thấy gì, và lần sau lại như vậy. Kẻ tấn công chỉ cần gửi id ngẫu nhiên là đi xuyên qua cache (vì thế gọi là "penetration") và đánh thẳng vào DB.

Cách chữa:

1. **Cache giá trị rỗng**: DB không thấy thì vẫn ghi vào cache một giá trị đặc biệt (`""`, `0`, `NullValue`) với **TTL ngắn** (30–60 giây), để không chiếm bộ nhớ lâu và để khi bản ghi được tạo thật thì sớm thấy.
2. **Validate request**: từ chối id sai định dạng, âm, vượt khoảng, chữ ký không hợp lệ ngay từ API, trước khi chạm cache.
3. **Bloom filter**: cấu trúc xác suất trả lời "**chắc chắn không có**" hoặc "**có thể có**". Không có false negative, có false positive với tỉ lệ chọn trước. Đặt nó trước cache: "chắc chắn không có" thì trả 404 luôn.

Kích thước: với `n` phần tử và tỉ lệ false positive `p`, số bit `m = −n·ln p / (ln 2)²`, số hàm băm `k = (m/n)·ln 2`. Mình cài một Bloom filter đơn giản bằng `BitSet` với 1 triệu id và `p = 1%`, rồi thử 1 triệu id không tồn tại:

```
bloom m=9585059 bits (1.14 MB), k=7, false positive rate=0.0101, no false negatives=true
```

1,14 MB cho 1 triệu id: rẻ hơn nhiều so với cache 1 triệu key rỗng. Trên Redis, module RedisBloom (`BF.RESERVE`, `BF.ADD`, `BF.EXISTS`) có sẵn trong Redis Stack và trong Redis 8; trong JVM có Guava `BloomFilter`.

:::tradeoff[Cache giá trị rỗng hay Bloom filter]{level=senior}
- **Cache giá trị rỗng**: đơn giản, tự đúng khi dữ liệu được tạo sau đó (hết TTL ngắn là thấy). Nhưng mỗi id rác chiếm một key; kẻ tấn công gửi 10 triệu id khác nhau là bạn có 10 triệu key rác, và id đầu tiên mỗi loại vẫn xuống DB.
- **Bloom filter**: chặn được cả tập id ngẫu nhiên với bộ nhớ cố định. Nhưng phải nạp đầy đủ từ DB, cập nhật mỗi khi thêm bản ghi, **không xoá được** phần tử (cần counting Bloom filter hoặc định kỳ xây lại), và ~1% request rác vẫn lọt.
- Thường dùng cả hai cộng validate: validate chặn rác rõ ràng, Bloom filter chặn id ngẫu nhiên, cache rỗng TTL ngắn đỡ phần lọt qua.
:::

:::pitfall[`disableCachingNullValues()` mở cửa cho penetration]{level=senior}
Cấu hình Redis cache mẫu của khoá học dùng `RedisCacheConfiguration...disableCachingNullValues()`. Khi đó, method `@Cacheable` trả `null` sẽ làm `RedisCache.put` ném `IllegalArgumentException` ("does not allow 'null' values"), nên thường người ta thêm `unless = "#result == null"`, và kết quả là **mọi id không tồn tại đều xuống DB mỗi lần**. Nếu endpoint có thể bị gọi với id tuỳ ý, hãy cho phép cache null (Spring lưu `NullValue` sentinel) với TTL ngắn, hoặc chặn bằng Bloom filter/validate trước.
:::

## 5. Hot key: vài key dồn vào một node

Redis Cluster chia key vào 16.384 slot (`CRC16(key) mod 16384`), mỗi slot nằm trên một node, nên một key luôn nằm trên **một** node. Nếu `product:34` và `product:88` nhận 80% traffic và cùng ở node 1, node 1 quá tải trong khi node 2, 3 rảnh. Thêm node không giúp gì.

```mermaid
flowchart LR
  App -->|80% traffic| N1[Node 1<br/>product:34, product:88]
  App -->|10%| N2[Node 2]
  App -->|10%| N3[Node 3]
```

Cách chữa:

- **Nhân bản key nóng**: lưu `product:34#1` … `product:34#N` trải trên nhiều node (suffix khác nhau rơi vào slot khác nhau); client chọn ngẫu nhiên một suffix khi đọc. Đổi lại, khi invalidate phải xoá **cả N bản**.
- **Local cache cho key nóng**: giữ key nóng trong Caffeine ở từng instance với TTL ngắn (1–5 giây). Redis chỉ nhận vài request mỗi giây mỗi pod cho key đó, bất kể traffic.
- **Đọc từ replica**: trải đọc sang replica của shard (`ReadFrom.REPLICA_PREFERRED` trong Lettuce). Cấu hình mẫu của khoá học chọn `ReadFrom.UPSTREAM` (chỉ đọc primary) để tránh đọc dữ liệu trễ, đổi lại không trải được tải đọc.

Phát hiện: `redis-cli --hotkeys` (cần policy LFU) hoặc metric phía client theo key; tránh `MONITOR` trên production.

:::til[Redis 6 có client-side caching với thông báo invalidation]{level=senior}
Từ Redis 6, client có thể bật `CLIENT TRACKING` (giao thức RESP3): Redis ghi nhớ client đã đọc key nào và **gửi thông báo invalidation** khi key đó bị sửa. Client giữ bản sao trong bộ nhớ và chỉ xoá khi được báo, nên local cache cho hot key không còn phải chọn giữa TTL dài (cũ) và TTL ngắn (nhiều miss). Lettuce hỗ trợ qua `ClientSideCaching`. Giá: Redis tốn bộ nhớ cho bảng tracking, và khi mất kết nối client phải xoá sạch bản sao.
:::

## 6. Big key: value quá to

Đa số value 1–2 KB, nhưng `product:34` chứa 5 MB (danh sách review nhúng thẳng vào JSON). Hậu quả:

- **Timeout**: đọc 5 MB qua mạng mất hàng chục ms; vì Redis chạy lệnh trên một thread, mọi lệnh khác xếp hàng sau nó.
- **Ngốn băng thông**: 1.000 lượt đọc/giây × 5 MB = 5 GB/s, vượt card mạng.
- **Sửa một phần là ghi lại cả value**: thêm một review là serialize và gửi lại 5 MB.
- **Nạp lại chậm** khi bị evict hoặc hết hạn.

Cách chữa: **nén** (gzip, zstd, Snappy) trước khi lưu; **chia nhỏ** (hash field theo phần, hoặc `product:34:reviews:page:1`); **TTL dài hơn** để ít phải nạp lại; **giới hạn số lượng** big key (review code, cảnh báo khi value vượt ngưỡng, ví dụ 100 KB); và **chọn đúng kho**: file lớn để ở object storage (S3) hoặc CDN, cache chỉ giữ đường dẫn.

Tìm big key: `redis-cli --bigkeys` (theo số phần tử) và `--memkeys` (theo bộ nhớ, dùng `MEMORY USAGE`), cả hai dùng `SCAN` nên an toàn hơn `KEYS`.

:::pitfall[`DEL` một big key chặn Redis; dùng `UNLINK`]{level=senior}
Xoá một hash hay list có hàng triệu phần tử bằng `DEL` giải phóng bộ nhớ **đồng bộ** trên thread chính, có thể chặn Redis hàng trăm ms đến vài giây. `UNLINK` (Redis 4+) gỡ key khỏi keyspace ngay rồi giải phóng bộ nhớ ở thread nền. Bật thêm `lazyfree-lazy-eviction`, `lazyfree-lazy-expire`, `lazyfree-lazy-user-del` để eviction, hết hạn và `DEL` cũng giải phóng ở nền (Redis 6.2+ có `lazyfree-lazy-user-flush` cho `FLUSHALL`).
:::

## 7. Hết bộ nhớ: chính sách thay thế

Khi đạt `maxmemory`, Redis làm theo `maxmemory-policy`:

| Policy | Hành vi |
| --- | --- |
| `noeviction` (mặc định) | từ chối lệnh ghi với lỗi OOM |
| `allkeys-lru` / `volatile-lru` | bỏ key ít được dùng gần đây (trong mọi key / chỉ key có TTL) |
| `allkeys-lfu` / `volatile-lfu` | bỏ key ít được dùng thường xuyên |
| `allkeys-random` / `volatile-random` | bỏ ngẫu nhiên |
| `volatile-ttl` | bỏ key sắp hết hạn nhất |

- **LRU** (Least Recently Used): hợp với hot key theo thời gian gần, thứ vừa được đọc có khả năng được đọc tiếp. Redis làm **LRU xấp xỉ**: lấy mẫu `maxmemory-samples` (mặc định 5) key rồi bỏ cái cũ nhất, không giữ danh sách liên kết toàn cục.
- **LFU** (Least Frequently Used): hợp với thứ nổi tiếng lâu dài, như tweet hot, nơi một lần quét qua dữ liệu cũ không nên đẩy chúng ra. Redis dùng bộ đếm logarit 8 bit có suy giảm theo thời gian (`lfu-decay-time`).
- **LRU + LFU**: Caffeine dùng **W-TinyLFU**: một cửa sổ LRU nhỏ cho key mới, một vùng chính chia probation/protected, và một bộ đếm tần suất dạng sketch quyết định key mới có được **nhận vào** hay không. Chống được một đợt quét làm trôi key nóng, hit rate thường gần tối ưu.
- **Allowlist nạp sẵn**: cho flash sale, danh sách sản phẩm biết trước được nạp vào cache trước giờ mở bán, không TTL, không bị evict (để ở instance/DB riêng hoặc local cache), thay vì hy vọng LRU đoán đúng.

:::pitfall[`volatile-*` với key không có TTL dẫn đến lỗi OOM]{level=senior}
Các policy `volatile-*` chỉ evict key **có TTL**. Nếu phần lớn key được set không kèm TTL (session quên `EX`, key nóng "không hết hạn"), Redis không tìm được gì để bỏ, và hành xử như `noeviction`: mọi lệnh ghi trả lỗi `OOM command not allowed`, cache-aside không nạp được và hit rate sụp. Dùng `allkeys-lru`/`allkeys-lfu` cho Redis thuần cache, và tách Redis dùng làm kho dữ liệu (session, khoá, hàng đợi) ra instance riêng với `noeviction`.
:::

## Bài tập

Bài tập local cache (danh sách sân bay với Caffeine) của buổi học này nằm ở [bài 3](/posts/redis-distributed-lock-review#bài-tập), kèm phần review lời giải mẫu.

### Bài 1: trang sản phẩm flash sale

Đề (diễn giải): 20h tối nay mở bán 50 sản phẩm, dự kiến 30.000 req/s vào trang chi tiết của chúng, DB chịu tối đa 2.000 query/s. Thiết kế cache để DB không sập.

Lời giải:

- **Allowlist nạp sẵn**: 19h50 job nạp 50 sản phẩm vào Redis, **không TTL**; giá/tồn kho hiển thị được job ghi đè mỗi 5 giây (refresh nền), nên không bao giờ có breakdown.
- **Hot key**: 50 key × 30.000 req/s dồn vào vài node; thêm **local cache** Caffeine TTL 2 giây ở từng pod. 40 pod × 50 key × 0,5 lần/giây = 1.000 lượt đọc Redis mỗi giây, thay vì 30.000.
- **Stampede**: `cache.get(key, loader)` trong Caffeine để mỗi pod chỉ một lần nạp mỗi key.
- **Penetration**: validate id thuộc allowlist, id khác trả 404 không chạm DB.
- **Avalanche**: các trang khác dùng TTL có jitter; bulkhead giới hạn query cache-miss đồng thời xuống DB, ví dụ 50.
- Trừ tồn kho không dựa vào cache: `UPDATE ... WHERE stock > 0` hoặc `DECR` nguyên tử, xem [transaction và locking](/posts/transaction-isolation-locking).

### Bài 2: tính kích thước Bloom filter

Đề (diễn giải): có 50 triệu user id, muốn chặn id không tồn tại với false positive 0,1%. Bloom filter tốn bao nhiêu bộ nhớ, bao nhiêu hàm băm?

Lời giải: `m = −n·ln p / (ln 2)² = 50·10⁶ × 6,908 / 0,4805 ≈ 719 triệu bit ≈ 90 MB`; `k = (m/n)·ln 2 ≈ 14,4 × 0,693 ≈ 10`. Mỗi lần thêm user mới phải `BF.ADD`; user bị xoá vẫn "có thể có" cho đến lần xây lại định kỳ. So với cache null: 90 MB cố định, chặn được cả 10 triệu id ngẫu nhiên khác nhau.

## Câu hỏi phỏng vấn

### Mid

:::interview[Cache avalanche, breakdown và penetration khác nhau thế nào?]{level=mid}
Avalanche: cache sập hoặc **rất nhiều** key hết hạn cùng lúc, tải đổ xuống DB trên diện rộng. Breakdown: **một** key nóng hết hạn, hàng nghìn request cùng miss và cùng nạp lại. Penetration: request hỏi key **không tồn tại** ở cả cache lẫn DB, nên luôn đi xuyên xuống DB. Chữa lần lượt bằng HA + jitter + bảo vệ DB; refresh nền/mutex/single-flight; cache null + validate + Bloom filter.
:::

:::interview[Bloom filter là gì và dùng ở đâu trong caching?]{level=mid}
Mảng bit cộng k hàm băm. Thêm phần tử thì bật k bit; kiểm tra thì nếu có bit nào tắt là chắc chắn không có, nếu tất cả bật là có thể có. Không có false negative, có false positive theo tỉ lệ chọn trước, không xoá được phần tử. Đặt trước cache để chặn penetration: id chắc chắn không tồn tại trả 404 ngay. 1 triệu id với 1% false positive chỉ tốn khoảng 1,2 MB.
:::

### Senior

:::interview[Một key nóng hết hạn làm DB quá tải. Bạn chọn cách chữa nào?]{level=senior}
Tuỳ tập key và số instance. Single-flight trong JVM (Caffeine `get(key, loader)`) luôn nên bật, nhưng nó chỉ gộp trong một pod. Với vài key thật sự nóng: không TTL và refresh nền, hoặc stale-while-revalidate (`refreshAfterWrite`) để request không bao giờ chờ. Khi cần chặn trên toàn cluster: mutex theo key trên Redis (`SET NX PX` + token), request khác trả giá trị cũ hoặc chờ ngắn. XFetch nếu muốn không khoá. Kèm bulkhead giới hạn số query nạp lại đồng thời xuống DB.
:::

:::interview[Cache null để chống penetration có nhược điểm gì?]{level=senior}
Mỗi id rác chiếm một key, nên kẻ tấn công dùng id ngẫu nhiên có thể làm đầy bộ nhớ và id đầu tiên mỗi loại vẫn xuống DB. TTL phải ngắn, nếu không bản ghi được tạo sau đó sẽ bị báo "không có" đến hết TTL. Với Spring, `disableCachingNullValues()` cộng `unless = "#result == null"` lại tắt hẳn cơ chế này. Kết hợp với validate và Bloom filter.
:::

:::interview[Hot key trên Redis Cluster: vì sao thêm node không giúp và bạn làm gì?]{level=senior}
Một key thuộc một slot, một slot nằm trên một node, nên toàn bộ traffic của key vẫn vào một node dù cluster có bao nhiêu node. Cách chữa: local cache TTL ngắn ở từng instance (hoặc client-side caching của Redis 6 với invalidation), nhân bản key thành N bản có suffix trải trên nhiều slot (phải xoá cả N khi invalidate), hoặc đọc từ replica nếu chấp nhận dữ liệu trễ. Phát hiện bằng `--hotkeys` với policy LFU hoặc metric phía client.
:::

:::interview[Big key gây vấn đề gì và xử lý thế nào?]{level=senior}
Value vài MB làm lệnh chậm và chặn các lệnh khác trên thread duy nhất, ngốn băng thông, sửa một phần phải ghi lại cả value, nạp lại chậm. Xử lý: nén, chia thành nhiều key hoặc hash field, TTL dài hơn, giới hạn kích thước trong review và cảnh báo, chuyển file lớn sang object storage. Tìm bằng `--bigkeys`/`--memkeys`; xoá bằng `UNLINK` thay vì `DEL`.
:::

:::interview[LRU, LFU, W-TinyLFU khác nhau thế nào, và Redis chọn policy nào?]{level=senior}
LRU bỏ key lâu nhất chưa được đọc, hợp với truy cập gần đây, nhưng một đợt quét có thể đẩy key nóng ra. LFU bỏ key ít được đọc nhất, hợp với thứ nổi tiếng lâu dài, cần suy giảm bộ đếm để thứ từng nóng không ở mãi. W-TinyLFU (Caffeine) kết hợp: cửa sổ LRU nhỏ cho key mới, bộ đếm tần suất quyết định có nhận key mới vào vùng chính hay không. Redis dùng LRU/LFU xấp xỉ theo mẫu; cho Redis thuần cache chọn `allkeys-lru` hoặc `allkeys-lfu`; `noeviction` mặc định chỉ hợp khi Redis là kho dữ liệu.
:::

:::interview[Redis cache cluster chết lúc cao điểm. Hệ thống của bạn nên hành xử thế nào?]{level=senior}
Lỗi phải đến nhanh (timeout client ngắn, circuit breaker mở), không treo thread. Đường cache-miss xuống DB đi qua bulkhead hoặc rate limit, phần vượt quá trả lỗi nhanh hoặc dữ liệu degrade (danh sách rỗng, giá trị mặc định) cho tính năng không quan trọng. Local cache L1 đỡ phần nóng nhất. Khi Redis phục hồi: nạp lại từ persistence hoặc warm-up key nóng trước, mở traffic dần. Về lâu dài: Sentinel/Cluster có replica, và load test kịch bản "Redis chết" để biết DB chịu được bao nhiêu.
:::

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
| big key | /bɪɡ kiː/ | key có value rất lớn | "We split the big key into pages and compressed each one." |
| eviction policy | /ɪˈvɪkʃn ˈpɒləsi/ | chính sách loại bỏ khi đầy bộ nhớ | "For a pure cache we use allkeys-lfu as the eviction policy." |
| warm-up | /ˈwɔːm ʌp/ | nạp sẵn dữ liệu vào cache | "We warm up the hot keys before reopening traffic." |
| bulkhead | /ˈbʌlkhed/ | vách ngăn giới hạn tài nguyên | "A bulkhead caps concurrent cache-miss queries to the database." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
