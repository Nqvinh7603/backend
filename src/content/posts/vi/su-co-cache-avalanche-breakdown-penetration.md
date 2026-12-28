---
title: "Các sự cố cache: avalanche, breakdown, penetration, hot key, big key"
description: "Nạp sẵn một triệu key lúc nửa đêm, đúng một giờ sau chúng hết hạn cùng lúc và database sập. Đi qua từng kiểu sự cố làm request lọt qua cache, cách chữa cho mỗi kiểu, và những cách chữa nghe hợp lý mà không có tác dụng."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [cache-avalanche, cache-stampede, cache-penetration, bloom-filter, hot-key, eviction-policy]
---

> Cụm bài **Cache**: [1. Cache-aside và invalidation](/posts/cache-aside-va-invalidation) · **2. Sự cố cache: avalanche, breakdown, penetration** · [3. Review code distributed lock bằng Redis](/posts/redis-distributed-lock-review)

:::summary
Cache đỡ 99% lượt đọc thì database phía sau chỉ quen chịu 1%, nên cache hỏng là database sập theo. Cộng thêm một khoảng ngẫu nhiên vào hạn của key, để mỗi key chỉ một request đi nạp, và chặn những id không tồn tại trước khi chúng xuống tới database. Key quá nóng thì giữ một bản ngay trong bộ nhớ của service.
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

Để sáng ra trang bán hàng chạy nhanh, team cho một job nạp sẵn 1 triệu sản phẩm vào Redis lúc 00:00, key nào cũng đặt hạn 3600 giây. Chạy thử thấy ổn. Đúng 01:00, cả triệu key biến mất, 10.000 request mỗi giây rơi thẳng xuống một database vốn chỉ nhận chừng 100 câu truy vấn mỗi giây. Connection cạn, request timeout, client gửi lại, và database sập.

Code không có bug nào. Lâu nay cache đỡ 99% lượt đọc, nên không ai để ý rằng database chưa bao giờ phải chịu phần còn lại.

## Một triệu key hẹn nhau hết hạn

Kiểu sự cố này gọi là cache avalanche. Chữa ở chỗ đặt hạn, cộng trừ một khoảng ngẫu nhiên để các key hết hạn rải ra:

```java
static long ttlWithJitter(long baseSeconds, double jitterRatio) {
    long spread = (long) (baseSeconds * jitterRatio);
    return baseSeconds + ThreadLocalRandom.current().nextLong(-spread, spread + 1);
}
// ttlWithJitter(600, 0.1) -> [644, 623, 553, 645, 651]: hết hạn rải trong 540–660 giây
```

Avalanche còn một dạng nặng hơn là cả Redis chết. Có replica và failover thì thời gian chết ngắn lại, nhưng trong vài chục giây đó database vẫn cần được che. Giới hạn số truy vấn do cache miss được chạy cùng lúc, chẳng hạn 50, phần dư trả lỗi sớm. Thà một số khách thấy lỗi còn hơn tất cả cùng thấy.

Lúc Redis sống lại cũng phải cẩn thận. Nó có thể trống trơn, mở hết traffic ngay là database gục lần hai. Nạp trước những key hay dùng rồi mở dần.

## Một key hết hạn, nghìn request cùng đi nạp

Trang chủ chỉ có một key, nhưng ai cũng đọc nó. Key hết hạn đúng giờ cao điểm thì hàng nghìn request cùng thấy cache trống và cùng chạy một câu truy vấn nặng. Trường hợp này gọi là breakdown, hay stampede.

Bạn chỉ cần một request đi lấy, những request khác đứng chờ kết quả đó. Caffeine có sẵn việc này:

```java
Cache<Long, Product> local = Caffeine.newBuilder()
        .expireAfterWrite(Duration.ofSeconds(2))   // hot key: Redis chỉ nhận vài lần/giây mỗi pod
        .build();
Product p = local.get(id, productRepo::load);     // single-flight: 100 thread cùng miss -> 1 lần nạp
// naive check-then-put, 100 threads: DB calls = 100
// cache.get(key, loader), 100 threads: DB calls = 1
```

Nó gộp trong phạm vi một JVM. Có 50 pod thì vẫn là 50 lần nạp, thường thì database chịu được. Key nào nạp quá nặng thì thêm khoá trên Redis, `SET lock:key token NX PX 3000`, để cả cụm chỉ một pod đi nạp. Còn vài key bạn biết trước là nóng, như trang chủ hay hàng flash sale, thì đừng đặt hạn. Cho một job ghi đè lên chúng vài giây một lần.

Nhiều người thêm `@Cacheable(sync = true)` rồi yên tâm. Với Caffeine thì nó làm đúng việc trên. Với `RedisCacheManager` cấu hình mặc định thì không có khoá nào cả, các request vẫn cùng nhau đi nạp.

## Bot hỏi những id không có thật

Gọi `/products/999999999` thì cache không có, database cũng không có, và vì không có gì để lưu nên lần sau lại xuống database. Một con bot quét id ngẫu nhiên là đủ biến cache thành vô dụng. Tên của nó là penetration.

Loại những id sai định dạng ngay ở API. Với id đúng dạng mà không có, lưu luôn câu trả lời "không có" trong 30 tới 60 giây. Bot dùng id mới mỗi lần thì cách này không đủ, lại còn đầy Redis vì rác. Lúc đó dùng Bloom filter, một cấu trúc rất nhỏ biết chắc id nào chưa từng có: 1 triệu id với tỉ lệ nhầm 1% chỉ tốn 1,14 MB. Nó không xoá được phần tử, nên lâu lâu phải dựng lại.

## Key quá nóng, value quá to

Redis Cluster chia key ra nhiều máy, nhưng một key vẫn nằm trọn trên một máy. Cả nước cùng xem một sản phẩm thì máy đó quá tải, và mua thêm máy không giúp gì. Bản Caffeine 2 giây ở trên chữa luôn chuyện này, đổi lại khách có thể thấy giá cũ thêm 2 giây.

Value vài MB thì làm mọi lệnh khác phải chờ mỗi khi có người đọc nó. Chia nhỏ ra, và khi xoá thì dùng `UNLINK` thay cho `DEL`.

Cuối cùng, xem lại `maxmemory-policy`. Mặc định là từ chối ghi khi đầy. Redis chỉ làm cache thì đặt `allkeys-lru` hoặc `allkeys-lfu`.

## Bài tập

### Bài 1: Flash sale lúc 20:00

Mở bán 50 sản phẩm, dự kiến 30.000 request mỗi giây vào trang chi tiết. Database chịu tối đa 2.000 truy vấn mỗi giây, service có 40 pod. Bạn chuẩn bị cache thế nào?

::::deep[Lời giải Bài 1]
1. Lúc 19:50, một job nạp 50 sản phẩm vào Redis không đặt hạn, rồi ghi đè mỗi 5 giây. Không key nào hết hạn giữa giờ bán.
2. Mỗi pod giữ thêm một bản Caffeine 2 giây, lấy bằng `cache.get(key, loader)`. 40 pod × 50 key × 0,5 lần mỗi giây là 1.000 lượt đọc Redis, thay cho 30.000.
3. Id ngoài 50 sản phẩm đó trả 404 luôn, không xuống database.
4. Tối đa 50 truy vấn do cache miss chạy cùng lúc.
5. Trừ kho không dựa vào cache. Dùng `UPDATE ... WHERE stock > 0` hoặc `DECR`.
::::

### Bài 2: "Đã chống stampede và penetration"

AI cấu hình `RedisCacheManager` với `disableCachingNullValues()` và `@Cacheable(value = "product", sync = true, unless = "#result == null")`. Service chạy 30 pod, bot đang quét id ngẫu nhiên. Câu mô tả ở trên sai những chỗ nào?

::::deep[Lời giải Bài 2]
Đoạn này còn chưa chạy được: `sync = true` không đi cùng `unless`, Spring ném `IllegalStateException` ngay lần gọi đầu. Phải bỏ `unless`.

Bỏ rồi thì stampede vẫn còn, vì với Redis cấu hình mặc định `sync` không khoá gì. Đặt Caffeine `get(key, loader)` phía trước, thêm khoá trên Redis cho vài key nạp nặng.

Penetration thì mở toang. Không lưu null nghĩa là mọi id của bot đều xuống database. Kiểm định dạng id, cho lưu null 30 giây. Id ngẫu nhiên quá nhiều thì thêm Bloom filter chứa mọi id đang có.
::::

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
