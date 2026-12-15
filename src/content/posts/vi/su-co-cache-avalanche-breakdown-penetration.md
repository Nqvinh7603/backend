---
title: "Các sự cố cache: avalanche, breakdown, penetration, hot key, big key"
description: "Sáu sự cố làm cache thành điểm yếu thay vì tấm khiên: cache sập, hàng loạt key hết hạn, key nóng hết hạn, key không tồn tại, key quá nóng, value quá to. Nguyên nhân, cách chữa (jitter, single-flight, null caching, Bloom filter, local cache) và chính sách eviction."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [cache-avalanche, cache-stampede, cache-penetration, bloom-filter, hot-key, eviction-policy]
---

> Cụm bài **Cache**: [1. Cache-aside và invalidation](/posts/cache-aside-va-invalidation) · **2. Sự cố cache: avalanche, breakdown, penetration** · [3. Review code distributed lock bằng Redis](/posts/redis-distributed-lock-review)

[Bài 1](/posts/cache-aside-va-invalidation) nói về chuyện cache **sai**; bài này nói về chuyện cache **không đỡ được tải**, nên request đổ thẳng xuống DB và DB sập dù code không có bug. Bạn sẽ nhận ra sáu sự cố, biết cách chữa và chọn được eviction policy. Nên đọc trước bài 1 (cache-aside, TTL); Redis bên trong có ở [cụm bài Redis](/posts/redis-ben-trong-vi-sao-nhanh).

:::summary
```mermaid
flowchart LR
  A["Avalanche: cache sập<br/>hoặc nhiều key cùng hết hạn"] --> DB[("DB chịu 1% tải")]
  B["Breakdown: một key nóng hết hạn"] --> DB
  P["Penetration: key không tồn tại"] --> DB
```

- Hit rate 99% nghĩa là DB chỉ được thiết kế cho **1% tải**: mất cache là sự cố.
- **Avalanche**: cache sập hoặc rất nhiều key hết hạn cùng lúc. Chữa: HA, bulkhead, TTL có **jitter**.
- **Breakdown**: **một** key nóng hết hạn, hàng nghìn request cùng nạp lại. Chữa: refresh nền, mutex, **single-flight**.
- **Penetration**: key không có ở cả cache lẫn DB. Chữa: validate, cache giá trị rỗng TTL ngắn, **Bloom filter**.
- **Hot key** không chữa bằng thêm node; **big key** chia nhỏ và xoá bằng `UNLINK`.

**Đọc tiếp nếu:** bạn sắp chuẩn bị cache cho flash sale.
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

**Tự viết:** single-flight, jitter, cache `NOT_FOUND` trong `BalanceQueryService` · **Được nhờ agent:** counter query, khung test đồng thời.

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

## 1. Vấn đề

Warm-up 1 triệu key lúc 00:00, cùng `TTL = 3600`. Đúng 01:00 cả triệu key biến mất, 10.000 req/s rơi xuống DB vốn chỉ nhận 100 query/s. Pool cạn, timeout, client retry, **DB sập**.

## 2. Ý chính

Cache là con đê, DB là cánh đồng chỉ chịu được một vũng nước.

| Sự cố | Điều gì xảy ra | Cách chữa chính |
| --- | --- | --- |
| **Avalanche** (sập) | cluster cache chết khi tải cao | Sentinel/Cluster, circuit breaker, bulkhead giới hạn query miss xuống DB |
| **Avalanche** (hết hạn) | nhiều key hết hạn cùng giây | TTL ± 10% jitter |
| **Breakdown** | một key nóng hết hạn, nghìn request cùng nạp (stampede) | refresh nền, mutex Redis, single-flight |
| **Penetration** | id không tồn tại, lần nào cũng xuống DB | validate, cache rỗng 30–60 giây, Bloom filter |
| **Hot key** | một key luôn nằm trên một node | local cache TTL 1–5 giây, nhân bản key `#1..#N` |
| **Big key** | value 5 MB chặn Redis | chia nhỏ, nén; xoá bằng `UNLINK` |

### 2.1 Chống stampede bằng gì?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Single-flight trong JVM (`cache.get(key, loader)`) | luôn bật, gần như miễn phí | là cách duy nhất khi có 50 pod: vẫn 50 lần nạp |
| Mutex Redis `SET lock:key token NX PX 3000` | key nóng trên nhiều pod | mọi key: thêm một round-trip mỗi miss |
| Refresh nền, không TTL | tập key nóng nhỏ, biết trước (trang chủ, flash sale) | không biết key nào nóng |

### 2.2 Những gì hay quên?

- Redis khởi động lại **rỗng**: mở traffic ngay là DB sập lần hai. Warm-up rồi mở từ từ.
- `@Cacheable(sync = true)` chỉ single-flight **trong một JVM** với Caffeine; với Redis nó không khoá theo key.
- Redis thuần cache dùng `allkeys-lru`/`allkeys-lfu`, không `volatile-*`.

## 3. Trong Java

```java
static long ttlWithJitter(long baseSeconds, double jitterRatio) {
    long spread = (long) (baseSeconds * jitterRatio);
    return baseSeconds + ThreadLocalRandom.current().nextLong(-spread, spread + 1);
}
// ttlWithJitter(600, 0.1) -> [644, 623, 553, 645, 651]: hết hạn rải trong 540–660 giây

Cache<Long, Product> local = Caffeine.newBuilder()
        .expireAfterWrite(Duration.ofSeconds(2))   // hot key: Redis chỉ nhận vài lần/giây mỗi pod
        .build();
Product p = local.get(id, productRepo::load);     // single-flight: 100 thread cùng miss -> 1 lần nạp
// naive check-then-put, 100 threads: DB calls = 100
// cache.get(key, loader), 100 threads: DB calls = 1
```

Ngôn ngữ khác: Go có `golang.org/x/sync/singleflight`; Node.js giữ một `Map` các Promise đang chạy theo key.

::::deep[Bloom filter: kích thước và giới hạn]
Bloom filter trả lời "**chắc chắn không có**" hoặc "có thể có": không có false negative, false positive theo tỉ lệ chọn trước.

Với `n` phần tử, tỉ lệ sai `p`: số bit `m = −n·ln p / (ln 2)²`, số hàm băm `k = (m/n)·ln 2`. 1 triệu id, `p = 1%`: **1,14 MB**, `k = 7`; đo lại được tỉ lệ sai 1,01%.

Giới hạn: phải nạp đủ id từ DB, thêm id mới bằng `BF.ADD`, **không xoá được** phần tử nên cần xây lại định kỳ. Redis 8 có sẵn `BF.RESERVE`/`BF.ADD`/`BF.EXISTS`; trong JVM có Guava `BloomFilter`.
::::

## 4. Làm việc với AI

**Giao cho AI:** cấu hình Caffeine + Redis hai tầng, job warm-up, test đếm số lần gọi DB khi 100 thread cùng miss.

**Tự kiểm trong code AI viết:**

- [ ] TTL có jitter, không phải một hằng số cho cả triệu key.
- [ ] Không dựa vào `@Cacheable(sync = true)` để chống stampede trên nhiều pod.
- [ ] Endpoint nhận id tuỳ ý có validate và cache null TTL ngắn hoặc Bloom filter.
- [ ] Không có `DEL` cho key lớn, không có `KEYS *` trên production.

## 5. Bài tập

### Bài 1: Flash sale 30.000 req/s

20h mở bán 50 sản phẩm, dự kiến 30.000 req/s vào trang chi tiết, DB chịu tối đa 2.000 query/s, có 40 pod. Thiết kế cache để DB không sập.

::::deep[Lời giải Bài 1]
- **Allowlist nạp sẵn**: 19h50 job nạp 50 sản phẩm vào Redis **không TTL**, ghi đè mỗi 5 giây: không có breakdown.
- **Hot key**: local cache Caffeine TTL 2 giây. 40 pod × 50 key × 0,5 lần/giây = 1.000 lượt đọc Redis mỗi giây, thay vì 30.000.
- **Stampede**: `cache.get(key, loader)` để mỗi pod một lần nạp mỗi key.
- **Penetration**: id ngoài allowlist trả 404, không chạm DB.
- **Bulkhead**: tối đa 50 query cache-miss đồng thời xuống DB.
- Trừ tồn kho không dựa vào cache: `UPDATE ... WHERE stock > 0` hoặc `DECR` nguyên tử.
::::

### Bài 2: "Đã chống trùng nạp"

AI cấu hình `RedisCacheManager` với `disableCachingNullValues()` và `@Cacheable(value = "product", sync = true, unless = "#result == null")`, mô tả "chống stampede và penetration". Service chạy 30 pod, bot đang quét id ngẫu nhiên. Có gì sai?

::::deep[Lời giải Bài 2]
- **Stampede**: `sync = true` với Redis không khoá theo key; dù có, chỉ là trong một JVM, 30 pod vẫn 30 lần nạp. Thêm Caffeine `get(key, loader)` phía trước, mutex Redis cho vài key thật nóng.
- **Không chạy được**: `sync = true` không hỗ trợ `unless`; Spring ném `IllegalStateException` ngay lần gọi đầu. Bỏ `unless`.
- **Penetration**: không cache null, nên mọi id bot gửi xuống DB mỗi lần. Validate định dạng id, cho cache null TTL 30 giây, hoặc Bloom filter chứa mọi id đã có.
::::

## Tóm tắt

- Avalanche là nhiều key hoặc cả cluster; breakdown là một key nóng; penetration là key không tồn tại.
- TTL luôn có jitter; cache rỗng sau restart phải warm-up.
- Single-flight luôn bật; `sync = true` không đủ trên nhiều pod.
- Thêm node không chữa hot key: dùng local cache.
- Redis thuần cache dùng `allkeys-lru`/`allkeys-lfu`; big key xoá bằng `UNLINK`.

Đọc thêm: [Cache-aside và invalidation](/posts/cache-aside-va-invalidation).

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
