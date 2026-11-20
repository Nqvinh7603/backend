---
title: "Cache-aside, write-around và bài toán lệch dữ liệu cache–DB"
description: "Cache nằm ở đâu, đo bằng gì, các chiến lược đọc/ghi, vì sao invalidation khó, và case study ba lần thử: update hay delete cache, thứ tự nào, race nào còn sót và cách đóng nó bằng TTL, retry, CDC, version."
date: 2026-11-18
area: system-design
level: mid
kind: concept
series: backend-advanced
tags: [cache-aside, write-around, cache-invalidation, race-condition, cdc, ttl]
---

> Cụm bài **Cache**: **1. Cache-aside và invalidation** · [2. Sự cố cache: avalanche, breakdown, penetration](/posts/su-co-cache-avalanche-breakdown-penetration) · [3. Review code distributed lock bằng Redis](/posts/redis-distributed-lock-review)

Redis có thể đưa API từ 80 ms xuống 5 ms, và mang theo bug mới: sửa tuổi 33 thành 34, F5 vẫn thấy 33, mười phút sau mới đúng. Bài này trả lời: **khi dữ liệu thay đổi, làm sao để cache không nói dối**, và nếu có thì tối đa bao lâu. Nên đọc trước [Transaction, isolation level và locking](/posts/transaction-isolation-locking) vì phần lớn bài là phân tích race condition; cách Redis lưu dữ liệu, xoá key hết hạn, persistence, replication và Cluster nằm ở [cụm bài Redis](/posts/redis-ben-trong-vi-sao-nhanh).

:::summary
- Hit rate 95% → 99%: latency giảm 0,8 ms, tải DB giảm **5 lần**.
- Combo phổ biến nhất: đọc **cache-aside**, ghi **write-around** (commit DB rồi **xoá** key), kèm TTL.
- Writer **xoá** key, không ghi giá trị: hai writer có thể `SET` cache ngược thứ tự với DB.
- Xoá **sau commit**, không phải trong `@Transactional`. Xoá trước thì lệch suốt lần ghi DB.
- Race còn sót (reader chậm nạp lại bản cũ) rất hiếm; đóng bằng TTL, double delete, version + tombstone, lease.
- DB và Redis không có transaction chung: lần xoá có thể lỗi, cần retry, outbox hoặc CDC.
- Bẫy số 1: nạp cache từ replica đang trễ thì xoá đúng thứ tự vẫn nạp lại bản cũ.

**Hình dung:** cache là tờ ghi chú dán trên bàn, DB là sổ cái. Sửa sổ cái xong thì xé tờ ghi chú; ai cần thì chép lại từ sổ. Đừng tự viết tờ ghi chú mới, vì hai người viết cùng lúc sẽ không biết tờ nào mới hơn.
:::

::::sheet
### Cache đo bằng hit rate
Cache giữ bản sao để đọc lại nhanh, là tấm khiên của database. **Hit rate** (tỉ lệ đọc trúng cache) quyết định tải DB: `(1 − h) × lượt đọc`; 95% lên 99% là tải giảm **5 lần**.

```mermaid
flowchart TD
  R["10.000 req/s đọc"] --> C["Cache: 1 ms"]
  C -- "hit 95%: lọt 500 query/s" --> D[("DB: 20 ms")]
  C -- "hit 99%: lọt 100 query/s" --> D
```

### Đọc theo cache-aside
**Cache-aside**: app tự đọc cache, miss thì đọc DB rồi ghi vào cache kèm TTL. Redis hỏng thì vẫn đọc được DB.

```mermaid
sequenceDiagram
  participant A as App
  participant C as Cache
  participant D as DB
  A->>C: GET customer:v1:42
  C-->>A: miss
  A->>D: SELECT customer 42
  D-->>A: age = 34
  A->>C: SET customer:v1:42, TTL 10 phút
  Note over A,C: lần đọc sau hit, không chạm DB
```

```java
String cached = readCache(key);       // 1. đọc cache
if (cached != null)
  return fromJson(cached);            // 2. hit
var view = store.findView(id);        // 3. miss -> DB
writeCache(key, toJson(view));        // 4. nạp kèm TTL
return view;
```

### Writer xoá, không ghi giá trị
Ghi giá trị mới vào cache thì hai writer có thể `SET` **ngược thứ tự** với DB. **Xoá** key thì không mang giá trị và làm hai lần như một.

```mermaid
sequenceDiagram
  participant W1 as Writer 1 (age=1)
  participant S as DB và cache
  participant W2 as Writer 2 (age=2)
  W1->>S: UPDATE DB age=1
  W2->>S: UPDATE DB age=2
  W2->>S: SET cache age=2
  W1->>S: SET cache age=1
  Note over S: DB=2, cache=1, sai đến hết TTL
  Note over S: đổi SET thành DEL: thứ tự nào cũng đúng
```

### Commit trước, xoá sau
Xoá trước thì reader nạp lại bản cũ suốt lần ghi DB. **Commit rồi xoá** chỉ lệch khi cả lần ghi lọt khe dưới 1 ms, rất hiếm; TTL chặn trên.

```mermaid
sequenceDiagram
  participant W as Writer (age 0→1)
  participant S as DB và cache
  participant R as Reader
  W->>S: DEL cache (xoá trước)
  R->>S: GET cache → miss
  R->>S: SELECT DB → age=0
  R->>S: SET cache age=0
  W->>S: UPDATE DB age=1, COMMIT
  Note over S: DB=1, cache=0, cũ đến hết TTL
```

```java
@TransactionalEventListener(
    phase = TransactionPhase.AFTER_COMMIT)
void onChanged(CustomerChanged e) { // sau COMMIT
    redis.delete("customer:v1:" + e.id());
}
```

### Khi lần xoá thất bại
DB và Redis **không có transaction chung**: `UPDATE` thành công mà `DEL` lỗi thì cache cũ đến hết TTL. Cần cơ chế thử lại.

```mermaid
flowchart TD
  F["UPDATE xong, DEL lỗi"] --> Q1{"Nhiều service, nhiều đường ghi?"}
  Q1 -- "có" --> CDC["CDC: Debezium đọc binlog/WAL"]
  Q1 -- "không" --> Q2{"Đã có outbox?"}
  Q2 -- "có" --> O["Outbox: cùng transaction với UPDATE"]
  Q2 -- "không" --> RT["Retry có backoff + TTL"]
  CDC --> DEL["DEL customer:v1:42 đến khi được"]
  O --> DEL
  RT --> DEL
```

### Ghi nhớ
- Combo mặc định: đọc cache-aside, ghi write-around, kèm TTL.
- Write-back chỉ cho counter, like; không cho số dư, đơn hàng.
- Double delete chỉ thu hẹp cửa sổ, không đóng hẳn.
- Số dư để duyệt rút tiền: đừng quyết định từ cache.
### Điểm phỏng vấn
- Update hay delete key? → Delete: idempotent, không race giữa hai writer.
- Xoá trước hay sau ghi DB? → Sau commit, kèm TTL ngắn vừa phải.
- Xoá cache thất bại? → Retry, outbox hoặc CDC, luôn có TTL.
### Lỗi thường gặp
- Xoá cache trong `@Transactional`: thực chất là xoá trước commit.
- Nạp cache từ replica đang trễ, nạp lại bản cũ dù xoá đúng thứ tự.
- Set key không kèm TTL: lần xoá lỗi là sai mãi.
::::

::::lab
**Nhiệm vụ:** Thêm Redis cache-aside cho `GET /accounts/{id}/balance` của MiniWallet (Phase 2), thấy số dư cũ sau khi chuyển tiền, rồi sửa bằng cách xoá key sau commit.

**Tự viết:** `BalanceQueryService`, listener xoá key, test · **Được nhờ agent:** dependency Redis, Testcontainers, cấu hình timeout.

1. Viết `balanceOf(id)`: đọc key `balance:v1:{id}`; miss thì đọc DB rồi `SET` kèm TTL 60 giây. Log HIT/MISS.
2. Gọi `GET /accounts/1/balance` hai lần: lần đầu MISS, lần sau HIT.
3. Chuyển 100 từ A (đang có 1000) sang B rồi gọi lại: API vẫn trả 1000.00 trong khi DB là 900.00.
4. Sửa: `transfer` publish event `BalanceChanged`; listener `@TransactionalEventListener(phase = AFTER_COMMIT)` xoá key của cả hai account.
5. Chạy lại bước 3: API trả 900.00.

### Kết quả phải thấy
```text
no invalidation : before {"accountId":1,"balance":1000.00} | after transfer {"accountId":1,"balance":1000.00} | db = 900.00 | ttl = 59 s
delete after commit : before {"accountId":1,"balance":1000.00} | after transfer {"accountId":1,"balance":900.00} | db = 900.00
```

### Thử phá
Đổi listener thành `@EventListener` thường (xoá trong transaction, tức trước commit), thêm `Thread.sleep(5000)` cuối `transfer` và gọi `GET` balance trong lúc đó. Reader miss, nạp lại 1000.00 chưa commit: transfer xong API vẫn trả 1000.00, DB là 900.00, TTL còn 56 giây.

### Agent hỏi lại bạn
- Vì sao writer xoá key chứ không `SET` số dư mới?
- Xoá sau commit còn race nào, vì sao hiếm, cái gì chặn trên?
- Có dùng số dư trong cache để kiểm tra đủ tiền khi chuyển không?
::::

## 1. Cache là gì và đo bằng gì

**Ý chính:** cache giữ tạm dữ liệu để đọc lại nhanh hơn, chỉ đáng tiền với dữ liệu nóng. Thước đo chính là hit rate (tỉ lệ lượt đọc trúng cache).

Trong cache là **bản sao** dữ liệu nguồn (một dòng `customer`) hoặc **kết quả tính** (tổng đơn hôm nay, trang search). *Cache là tấm khiên của database*: DB đắt và khó scale ngang, cache hấp thụ phần lớn lượt đọc. Giá phải trả: **hiệu năng vs chi phí** và **hiệu năng vs nhất quán**.

Dữ liệu nóng là phần nhỏ dữ liệu nhận phần lớn lượt đọc (80/20). Với hit rate `h`:

```
latency trung bình ≈ t_cache + (1 − h) × t_db
tải xuống DB        = (1 − h) × tổng lượt đọc
```

Ví dụ `t_cache = 1 ms`, `t_db = 20 ms`, 10.000 req/s:

| Hit rate | Latency trung bình | Query/s xuống DB |
| --- | --- | --- |
| 95% | 2 ms | 500 |
| 99% | 1,2 ms | 100 |

Latency gần như không đổi, nhưng tải DB giảm 5 lần. Nên khi hit rate tụt (deploy đổi format key, xoá nhầm cả cache), DB chết trước.

:::til[Cache khác buffer]{level=junior}
**Cache** giữ bản sao để **đọc lại nhiều lần**; mất cache chỉ làm chậm. **Buffer** chứa tạm dữ liệu **đang trên đường** sang thành phần khác, như hàng đợi: ghi vào, lấy ra một lần (buffer ghi log, socket buffer, batch của Kafka producer). Mất buffer là mất dữ liệu.
:::

## 2. Cache nằm ở đâu

**Ý chính:** cùng một dữ liệu có thể nằm cùng lúc ở bốn lớp (client, CDN/proxy, app, Redis), mỗi lớp hết hạn theo cách riêng. Đây là một nửa lý do invalidation khó.

```mermaid
flowchart LR
  C[Client<br/>cache response] --> CDN[CDN<br/>html, js, css, media]
  C --> P[Reverse proxy<br/>file tĩnh]
  CDN --> S
  P --> S[App server<br/>local cache: config,<br/>danh mục nhỏ]
  S --> R[Remote cache Redis<br/>kết quả query, kết quả tính,<br/>dữ liệu dùng chung]
  S --> DB[(Database<br/>buffer pool)]
  R -. miss .-> DB
```

HTTP cache phía client thì không ai xoá được. MySQL bỏ *query cache* từ 8.0 cũng vì invalidation: mỗi lần ghi bảng phải xoá mọi kết quả liên quan dưới một mutex toàn cục.

## 3. Chiến lược đọc

**Ý chính:** read-through để thư viện cache tự nạp khi miss; cache-aside để app tự làm cả năm bước. Cache-aside phổ biến nhất với Redis.

Trước khi hỏi "lưu thế nào", hỏi "**dữ liệu được truy cập thế nào**": đọc hay ghi.

- **Read-through**: app chỉ nói chuyện với cache; khi miss, thư viện cache gọi loader đọc DB rồi lưu (Caffeine `LoadingCache`, `@Cacheable` của Spring nhìn từ phía app).
- **Cache-aside (read-aside)**: app tự đọc cache, miss thì đọc DB rồi ghi vào cache.

```mermaid
sequenceDiagram
  participant A as App
  participant C as Cache
  participant D as DB
  A->>C: 1. GET key
  C-->>A: 2a. hit: trả value
  A->>D: 2b. miss: SELECT
  D-->>A: 3. row
  A->>C: 4. SET key value EX ttl
  A-->>A: 5. trả kết quả
```


Cache-aside **chịu được Redis hỏng** (thì đọc DB, nếu client có timeout ngắn) và cache được **mọi hình dạng dữ liệu** (DTO đã join 3 bảng). Đổi lại, logic nằm trong app và có **cửa sổ lệch dữ liệu** giữa lúc đọc DB và lúc ghi cache (mục 6).

::::deep[Code cache-aside với Spring Boot 3 và bẫy timeout của Redis client]
Tự bắt lỗi cache để "chịu được cache hỏng" là thật:

```java
@Service
class CustomerQueryService {
    private static final Duration TTL = Duration.ofMinutes(10);
    private final StringRedisTemplate redis;
    private final CustomerStore store;
    private final ObjectMapper json;

    static String key(long id) { return "customer:v1:" + id; }

    public CustomerView get(long id) {
        String key = key(id);
        String cached = readCache(key);                       // 1. đọc cache
        if (cached != null) return fromJson(cached);          // 2. hit
        CustomerView view = store.findView(id)                // 3. miss -> DB
            .orElseThrow(() -> new NoSuchElementException("customer " + id));
        writeCache(key, toJson(view));                        // 4. nạp lại kèm TTL
        return view;
    }

    private String readCache(String key) {
        try {
            return redis.opsForValue().get(key);
        } catch (DataAccessException e) {                     // Redis chết/timeout: rơi về DB
            log.warn("cache read failed for {}: {}", key, e.getMessage());
            return null;
        }
    }
    // writeCache: set(key, value, TTL) trong try/catch tương tự; toJson/fromJson dùng ObjectMapper
}
```

Key có **version** (`v1`) để đổi cấu trúc DTO chỉ cần chuyển sang `v2`; value là JSON thay vì JDK serialization.

:::pitfall["Cache hỏng thì rơi về DB" là sai nếu client Redis không có timeout ngắn]{level=mid}
Cache-aside chỉ chịu được Redis hỏng khi lỗi đến **nhanh**. Redis treo (mạng chập chờn, đang failover) thì mỗi request chờ đến command timeout; Lettuce mặc định 60 giây. Với 200 thread Tomcat, vài giây là cạn pool và cả service đứng dù DB vẫn khoẻ. Đặt `spring.data.redis.timeout` vài chục đến vài trăm ms, `connect-timeout` ngắn, và dùng circuit breaker (cầu dao: lỗi nhiều thì tạm bỏ qua Redis).
:::
::::

## 4. Chiến lược ghi

**Ý chính:** ghi cache cùng lúc với DB (write-through), ghi cache rồi flush DB sau (write-back), hoặc ghi DB rồi xoá cache (write-around). Với dữ liệu nghiệp vụ, write-around + cache-aside là mặc định hợp lý.

- **Write-back** trả về ngay, flush DB sau theo lô; tên mượn từ CPU (ghi vào cache rồi mới đẩy xuống RAM).
- **Write-around** tách rời cache và DB, thường xoá cache bất đồng bộ; dữ liệu vừa ghi nhiều vừa đọc nhiều sẽ miss liên tục.

:::tradeoff[Write-through, write-back hay write-around]{level=mid}
- **Write-through**: khi đọc ngay sau ghi là phổ biến và phải thấy bản mới; ghi chậm thêm một round-trip. Vẫn có race nếu hai writer song song.
- **Write-back**: cho dữ liệu ghi rất dày, mất một ít không sao (counter, like, last-seen). Không dùng cho số dư, đơn hàng.
- **Write-around + cache-aside**: mặc định cho dữ liệu nghiệp vụ, DB là nguồn sự thật. Giá: phải lo invalidation và chấp nhận vài ms đến vài giây dữ liệu cũ.
:::

## 5. Vấn đề chung: lệch dữ liệu và invalidation

**Ý chính:** mọi chiến lược đều có lúc cache nói Age=26 khi DB đã là 27. Cách chữa là cache invalidation (loại bỏ dữ liệu không còn đúng); nó khó vì thời điểm, đồng thời, quan hệ dữ liệu và cache nằm khắp nơi.

Bốn kiểu invalidation:

- **Time-based**: TTL (time to live, thời gian sống của key), tự hết hạn.
- **Command-based**: ghi xong thì app update hoặc delete key.
- **Event-based**: nghe sự kiện thay đổi (event, CDC) rồi xoá.
- **Group-based**: xoá cả nhóm theo tag hoặc prefix.

Ngoài thời điểm (TTL bao lâu?) và race, còn **quan hệ dữ liệu** (một `product` nằm trong key chi tiết, trang danh sách, kết quả search) và **khó tìm nguyên nhân**: lỗi phụ thuộc thứ tự thời gian rồi tự hết sau TTL.

::::deep[Xoá theo nhóm: KEYS, SCAN, tag set và namespace có version]
:::pitfall[Xoá theo nhóm bằng `KEYS prefix*` làm treo Redis]{level=mid}
`KEYS` duyệt toàn bộ keyspace trong một lệnh trên thread duy nhất của Redis; với vài triệu key, mọi client khác bị chặn hàng trăm ms trở lên. Thay bằng `SCAN` theo lô, một Set chứa các key của nhóm (tag set), hoặc **namespace có version**: key là `shop:7:v{n}:page:3`, "xoá" cả nhóm chỉ cần `INCR shop:7:ver`; key cũ không ai đọc nữa và tự hết TTL.
:::
::::

## 6. Case study: ba lần thử sửa lệch dữ liệu

**Ý chính:** update cache thì hai writer làm lệch; delete thì không. Với reader, "xoá trước" lệch thường xuyên, còn "commit DB rồi xoá" chỉ lệch trong một race rất hiếm, nên đó là đáp án.

Phía đọc là cache-aside; phía ghi là write-around, chọn **update** (ghi giá trị mới vào cache) hay **delete** (xoá key). Mọi sơ đồ dưới khớp với một chương trình nhỏ phát lại từng thứ tự xen kẽ (interleaving) trên "DB" và "cache" bằng `HashMap`.

### Lần thử 1: update cache, trước hay sau DB?

```mermaid
sequenceDiagram
  participant W1 as Request 1 (age=1)
  participant C as Cache
  participant D as DB
  participant W2 as Request 2 (age=2)
  Note over W1,W2: Update cache trước
  W1->>C: SET age=1
  W2->>C: SET age=2
  W2->>D: UPDATE age=2
  W1->>D: UPDATE age=1
  Note over C,D: cache=2, DB=1 → DB sai
  Note over W1,W2: Update cache sau
  W1->>D: UPDATE age=1
  W2->>D: UPDATE age=2
  W2->>C: SET age=2
  W1->>C: SET age=1
  Note over C,D: DB=2, cache=1 → cache sai đến hết TTL
```

:::pitfall[Ghi giá trị mới vào cache sau khi ghi DB vẫn lệch khi có hai writer]{level=mid}
Update trước hay sau đều có interleaving làm lệch (sơ đồ trên): cập nhật sau thì cache sai đến hết TTL, cập nhật trước thì DB sai. Hai hệ thống không có transaction chung thì thứ tự giữa chúng không được đảm bảo; writer nên xoá key chứ đừng ghi giá trị.
:::

### Lần thử 2: delete cache

Hai writer ghi DB rồi xoá key, thứ tự nào cũng đúng: row lock tuần tự hoá hai `UPDATE`, cache rỗng, lần đọc sau nạp lại. **Delete idempotent (làm hai lần như một) và không mang giá trị.** Nhưng **reader** cũng ghi vào cache (bước 4), nên lần thử 3 xét writer đấu reader với combo **RA + DWA** (Read-Aside + Delete-Write-Around).

### Lần thử 3: RA + DWA, writer đấu với reader

**Xoá cache trước, rồi update DB:**

```mermaid
sequenceDiagram
  participant W as Writer (age 0→1)
  participant C as Cache
  participant D as DB
  participant R as Reader
  W->>C: DEL age
  R->>C: GET age (miss)
  R->>D: SELECT age → 0
  R->>C: SET age=0
  W->>D: UPDATE age=1
  Note over C,D: cache=0 (cũ), DB=1 — cũ đến hết TTL
```

Cửa sổ **rộng**: cả câu `UPDATE` và transaction quanh nó.

**Update DB trước, rồi xoá cache:**

```mermaid
sequenceDiagram
  participant R as Reader
  participant D as DB
  participant C as Cache
  participant W as Writer (age 0→1)
  R->>C: GET age (miss)
  R->>D: SELECT age → 0
  W->>D: UPDATE age=1 (commit)
  W->>C: DEL age
  R->>C: SET age=0
  Note over D,C: DB=1, cache=0 — vẫn lệch
```

Vẫn lệch, nhưng cần đủ ba điều kiện: key đang không có trong cache, reader đọc DB trước khi writer commit, và writer làm xong `UPDATE` + commit + `DEL` **lọt giữa** lúc reader đọc DB và lúc reader `SET`. Khe đó chỉ là một round-trip Redis (dưới 1 ms), còn một lần ghi có commit (fsync redo log/WAL) lâu hơn nhiều, nên rất hiếm.

### Đáp án

**Update DB trước, xoá cache sau**, kèm **TTL ngắn vừa phải** làm lưới an toàn cho race hiếm đó hoặc lần xoá bị lỗi.

:::tradeoff[Xoá cache trước hay sau khi ghi DB]{level=mid}
- **Xoá trước, ghi DB sau**: cửa sổ lệch bằng cả lần ghi DB (hàng chục ms). Gần như chắc chắn xảy ra với key nóng.
- **Commit DB trước, xoá sau**: chỉ lệch khi cả lần ghi DB lọt vào khe dưới 1 ms của reader. Hiếm, có TTL chặn trên.
- Chọn commit trước, xoá sau, kèm TTL. Không chịu nổi cả cửa sổ hiếm đó thì thêm double delete, version, lease (mục 7), hoặc đừng cache.
:::

:::pitfall[Xoá cache bên trong `@Transactional` là xoá trước commit]{level=mid}
`repo.save(c); redis.delete(key);` trong method `@Transactional` trông như "ghi DB rồi xoá", nhưng `UPDATE` chưa commit khi `delete` chạy. Reader miss lúc đó nạp lại giá trị cũ: đúng kịch bản "xoá trước". Xoá phải chạy **sau commit**: `@TransactionalEventListener(phase = AFTER_COMMIT)`, `TransactionSynchronization.afterCommit`, hoặc cache manager transaction-aware (`RedisCacheManager.builder(f).transactionAware()`, hoãn `put`/`evict` đến sau commit) nếu dùng `@CacheEvict`.
:::

::::deep[Code xoá cache sau commit với Spring]
Phía ghi publish event, việc xoá chạy sau commit:

```java
@Transactional
public void changeAge(long id, int age) {
    store.updateAge(id, age);
    events.publishEvent(new CustomerChanged(id));         // chỉ được giao sau COMMIT
}

@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void onChanged(CustomerChanged event) {
    String key = CustomerQueryService.key(event.id());
    try {
        redis.delete(key);
    } catch (DataAccessException e) {
        retryQueue.enqueue(key);                          // thử lại bất đồng bộ, có backoff
    }
}
```
::::

:::pitfall[Đọc từ replica khi miss có thể nạp lại giá trị cũ dù đã xoá đúng thứ tự]{level=senior}
Nạp cache từ **read replica** thì "commit trên primary rồi xoá" không đủ: reader miss ngay sau lần xoá, replica còn trễ 200 ms nên trả giá trị cũ, và nó nằm trong cache đến hết TTL. Race này xảy ra mỗi khi replication lag (độ trễ replica) lớn hơn khoảng cách giữa hai request. Chữa: nạp cache từ primary, double delete với độ trễ lớn hơn lag, hoặc invalidation bằng CDC đọc từ chính replica đó.
:::

## 7. Vượt slide: đóng nốt khe hở còn lại

**Ý chính:** ba cách đóng race "reader chậm nạp lại bản cũ": double delete chỉ thu hẹp cửa sổ; version + tombstone và lease từ chối bản cũ một cách xác định.

- **Delayed double delete**: xoá ngay sau commit, rồi xoá lần nữa sau khoảng trễ lớn hơn một lần đọc DB cộng replication lag (vài trăm ms đến vài giây). Chạy lần hai qua delay queue hoặc job, không `Thread.sleep` trong request.
- **Version + tombstone**: mỗi dòng có cột `version` tăng mỗi lần ghi. Thay vì `DEL`, writer ghi tombstone (dấu "đã xoá") "vô hiệu ở version N" có TTL ngắn; reader chỉ được nạp nếu version nó đọc **không cũ hơn**.
- **Lease** (paper "Scaling Memcache at Facebook"): khi miss, memcache cấp **lease token**; chỉ `SET` được kèm token, và `DELETE` trong lúc ấy huỷ token. Redis không có lease sẵn; tombstone + version là cách mô phỏng gần nhất.

::::deep[Lua cho version + tombstone, kết quả chạy và chi tiết lease]
Điều kiện và ghi phải nguyên tử, nên dùng Lua:

```lua
-- populate: KEYS[1]=key ARGV[1]=version ARGV[2]=payload ARGV[3]=ttlMs
local cur = redis.call('HGET', KEYS[1], 'v')
if cur and tonumber(cur) > tonumber(ARGV[1]) then return 0 end
if cur and tonumber(cur) == tonumber(ARGV[1]) and redis.call('HEXISTS', KEYS[1], 'data') == 1 then return 0 end
redis.call('HSET', KEYS[1], 'v', ARGV[1], 'data', ARGV[2])
redis.call('PEXPIRE', KEYS[1], ARGV[3])
return 1
-- invalidate (newVersion): nếu version hiện có nhỏ hơn thì DEL key, HSET v=newVersion, PEXPIRE ngắn
```

Chạy với Redis 7, reader chậm đọc version 7, writer nâng lên 8:

```
writer invalidate(v8) -> 1
stale reader populate(v7) -> 0 (0 = rejected)
fresh reader populate(v8) -> 1 {v=8, data={"age":34}}
```

Lease của memcache còn giới hạn tần suất cấp token cho mỗi key, nên chặn luôn thundering herd (cả đàn request cùng lao xuống DB) khi key nóng hết hạn ([bài 2](/posts/su-co-cache-avalanche-breakdown-penetration)).
::::

:::tradeoff[TTL ngắn, double delete, version hay lease]{level=senior}
- **Chỉ TTL ngắn**: đơn giản nhất, chặn trên thời gian sai; đủ cho đa số dữ liệu hiển thị.
- **Delayed double delete**: thêm delay queue; đóng race reader chậm và replication lag nếu delay đủ lớn, không tuyệt đối.
- **Version + tombstone (Lua)**: xác định; cần cột version, mọi đường nạp cache phải qua script.
- **Lease**: giải cả stale set lẫn thundering herd; cần cache server hỗ trợ hoặc tự xây.
- Dữ liệu tuyệt đối không được cũ (số dư để duyệt rút tiền): đừng ra quyết định từ cache.
:::

## 8. Sự cố 01: không có tính nguyên tử giữa DB và cache

**Ý chính:** `UPDATE` thành công nhưng `DEL` trên Redis lỗi thì cache giữ bản cũ đến hết TTL. Phải làm cho việc xoá được thử lại đến khi xong: retry, outbox hoặc CDC.

Khách hàng X sửa tuổi 33 → 34 rồi phàn nàn "phải một lúc sau mới thấy", dù hệ thống làm đúng thứ tự. `DEL` đã **thất bại** (timeout, Redis đang failover, pod bị kill giữa chừng).

- **Retry**: đồng bộ có backoff, hoặc qua queue.
- **Outbox**: ghi dòng `cache_invalidation(key)` trong cùng transaction với `UPDATE`; job đọc outbox rồi xoá key.
- **CDC** (change data capture, đọc log thay đổi của DB qua binlog/WAL): Debezium, Canal hoặc consumer tự viết xoá key, kể cả thay đổi từ script hay admin sửa tay.

```mermaid
flowchart LR
  App[App] -->|UPDATE customer| DB[(DB)]
  DB -->|binlog / WAL| CDC[CDC connector<br/>Debezium]
  CDC -->|change event| K[[Kafka topic]]
  K --> Inv[Invalidator]
  Inv -->|DEL customer:v1:42<br/>retry đến khi được| R[(Redis)]
  App -->|cache-aside read| R
```

:::tradeoff[Retry trong app, outbox hay CDC để đảm bảo invalidation]{level=senior}
- **Retry trong app**: không thêm hạ tầng; mất nếu process chết giữa commit và lần xoá, mọi đường ghi phải nhớ gọi xoá.
- **Outbox**: nguyên tử với transaction, chỉ cần một bảng và một job; mọi đường ghi vẫn phải ghi outbox.
- **CDC**: bắt **mọi** thay đổi kể cả ngoài app, at-least-once, đúng thứ tự log. Giá: vận hành Debezium/Kafka, trễ thêm vài trăm ms, map thay đổi bảng sang key phái sinh.
- Chọn: retry + TTL cho dữ liệu thường; outbox nếu đã có outbox cho event khác; CDC khi nhiều service hoặc nhiều đường ghi chạm vào dữ liệu được cache.
:::

::::deep[Vận hành CDC: replication slot của PostgreSQL và binlog của MySQL]
:::pitfall[Replication slot của PostgreSQL bị bỏ quên làm đầy disk]{level=senior}
CDC trên PostgreSQL đọc WAL qua **logical replication slot** (`wal_level = logical`, plugin `pgoutput`). Slot giữ mọi WAL consumer chưa xác nhận; connector dừng vài ngày (hoặc bị xoá mà slot thì không) là WAL dồn đến khi disk primary đầy. Giám sát `pg_replication_slots`, đặt `max_slot_wal_keep_size` (PG 13+). MySQL không có slot: binlog bị xoá theo `binlog_expire_logs_seconds`, nên rủi ro ngược lại là connector dừng lâu hơn thời gian giữ binlog thì phải snapshot lại; và cần `binlog_format = ROW`.
:::
::::

## Bài tập

### Bài 1: chọn chiến lược cho từng loại dữ liệu

Đề (diễn giải): sàn thương mại điện tử có (a) danh sách tỉnh/thành, (b) chi tiết sản phẩm (giá đổi vài lần một ngày), (c) lượt xem sản phẩm, (d) số dư ví. Chọn chiến lược và TTL.

::::deep[Lời giải Bài 1]
| Dữ liệu | Chiến lược | TTL |
| --- | --- | --- |
| Tỉnh/thành | local cache (Caffeine), nạp lúc khởi động | vài giờ |
| Chi tiết sản phẩm | cache-aside + delete sau commit, CDC nếu nhiều đường ghi | 5–15 phút, có jitter |
| Lượt xem | write-back: `INCR` trên Redis, job flush xuống DB mỗi phút | không |
| Số dư ví | không dùng cache để quyết định; chỉ hiển thị với TTL rất ngắn | 0–5 giây |
::::

### Bài 2: tìm race trong đoạn code

Đề (diễn giải): đoạn code sau thỉnh thoảng làm trang sản phẩm hiển thị giá cũ hàng giờ. Tìm nguyên nhân và sửa.

```java
@Transactional
public void updatePrice(long id, BigDecimal price) {
    redis.delete("product:" + id);
    productRepository.updatePrice(id, price);
    auditService.record(id, price);   // gọi HTTP sang service khác, ~300 ms
}
// key product:* được set không kèm TTL
```

::::deep[Lời giải Bài 2]
Ba lỗi cộng hưởng:

- Xoá **trước** khi ghi DB, lại còn trước commit, nên cửa sổ lệch kéo dài suốt transaction, gồm cả lời gọi HTTP 300 ms; reader nào miss trong đó nạp giá cũ.
- Key không có TTL nên giá cũ sống đến lần sửa giá tiếp theo.
- Lời gọi audit nằm trong transaction làm transaction dài ra.

Sửa: ghi DB, publish event, xoá ở `AFTER_COMMIT` có retry, đặt TTL cho mọi key, và đưa lời gọi audit ra khỏi transaction (hoặc qua outbox).
::::

## Ghi nhớ

- Tính được tải DB giảm bao nhiêu khi hit rate tăng từ 95% lên 99%.
- Giải thích được vì sao writer nên xoá key thay vì ghi giá trị mới.
- Vẽ được race "xoá trước" và race "commit trước, xoá sau", và vì sao cái sau hiếm.
- Biết vì sao xoá trong `@Transactional` là sai và cách đưa nó ra sau commit.
- So sánh được retry, outbox, CDC; và double delete, version + tombstone, lease.

## Câu hỏi phỏng vấn

### Junior

:::interview[Cache-aside hoạt động thế nào?]{level=junior}
**App đọc cache trước; miss thì đọc DB, ghi vào cache kèm TTL rồi trả về.**

Phía ghi thường là write-around: ghi DB rồi xoá key. Ưu: Redis hỏng vẫn đọc được DB, cache lưu được dạng khác bảng. Nhược: logic nằm trong app và có cửa sổ dữ liệu cũ.
:::

:::interview[Cache hit rate là gì và vì sao quan trọng?]{level=junior}
**Tỉ lệ lượt đọc được cache phục vụ; nó quyết định tải xuống DB.**

Tải DB bằng `(1 − hit rate) × lượt đọc`, nên từ 95% lên 99% giảm 5 lần tải DB. Hit rate cao khi dữ liệu có phân bố nóng (80/20). Hit rate tụt sau deploy thường là dấu hiệu đổi format key hoặc xoá nhầm cả cache.
:::

### Mid

:::interview[Khi dữ liệu thay đổi, nên update hay delete key trong cache? Vì sao?]{level=mid}
**Delete, vì ghi giá trị từ phía writer có race giữa hai writer, còn delete thì đổi chỗ vẫn đúng.**

A ghi DB, B ghi DB, B set cache, A set cache: cache giữ giá trị của A trong khi DB là của B. Delete không mang giá trị và idempotent; lần đọc sau nạp lại từ DB. Delete còn tránh tốn công tính giá trị cho key có thể không ai đọc.
:::

:::interview[Ghi DB trước rồi xoá cache, hay xoá cache trước? Vì sao?]{level=mid}
**Ghi DB (commit) trước, xoá sau, kèm TTL; "sau" nghĩa là sau commit, không phải sau câu UPDATE trong transaction.**

Xoá trước thì reader miss trong lúc DB đang ghi sẽ nạp giá trị cũ, cửa sổ bằng cả thời gian ghi. Ghi trước thì chỉ lệch khi một lần ghi DB hoàn chỉnh lọt vào khe rất nhỏ giữa lúc reader đọc DB và lúc reader set cache, rất hiếm vì thao tác cache nhanh hơn nhiều. TTL chặn trên trường hợp xấu.
:::

:::interview[Write-through, write-back và write-around khác nhau thế nào?]{level=mid}
**Khác ở chỗ ghi vào đâu trước và lúc nào trả về.**

- Write-through ghi cache và DB đồng bộ rồi mới trả về: cache luôn mới, ghi chậm hơn.
- Write-back ghi cache rồi trả về, flush DB sau: rất nhanh nhưng mất dữ liệu nếu cache chết, hợp cho counter.
- Write-around ghi DB rồi vô hiệu hoá cache: cache chỉ chứa thứ được đọc, nhưng dữ liệu ghi nhiều đọc nhiều sẽ miss liên tục.
:::

### Senior

:::interview[Ghi DB thành công nhưng xoá cache thất bại. Bạn đảm bảo invalidation thế nào?]{level=senior}
**DB và cache không có transaction chung, nên làm cho việc xoá được thử lại đến khi thành công, và luôn có TTL làm chặn trên.**

- Retry có backoff trong app (mất nếu process chết).
- Outbox ghi "ý định xoá" trong cùng transaction rồi job xoá.
- CDC đọc binlog/WAL và xoá key, bắt cả thay đổi ngoài app.

Với Postgres giám sát replication slot; với MySQL cần `binlog_format=ROW` và giữ binlog đủ lâu.
:::

:::interview[Đã ghi DB trước rồi xoá sau commit mà vẫn thấy dữ liệu cũ kéo dài. Bạn nghi ngờ gì?]{level=senior}
**Nghi đầu tiên là nạp cache từ replica đang trễ, rồi đến lần xoá lỗi im lặng và các lớp cache khác.**

(1) Nạp cache từ read replica đang trễ. (2) Xoá thất bại im lặng (bắt exception rồi bỏ qua). (3) Còn lớp cache khác: local cache từng pod, CDN, HTTP cache của client. (4) Key phái sinh chưa được xoá. (5) Key không có TTL. Kiểm tra bằng metric invalidation, `TTL key`, và so thời điểm commit với thời điểm `SET` cuối của key.
:::

:::interview[Làm sao đóng hẳn race "reader chậm nạp giá trị cũ sau khi writer đã xoá"?]{level=senior}
**Muốn đóng hẳn thì dùng version + tombstone hoặc lease; double delete chỉ thu hẹp cửa sổ.**

- Delayed double delete: xoá lần hai sau khoảng trễ lớn hơn thời gian đọc DB cộng replication lag.
- Version + tombstone bằng Lua: chỉ cho nạp nếu version đọc từ DB không cũ hơn version đã vô hiệu (xác định, cần cột version).
- Lease như memcache của Facebook: set bị từ chối nếu có delete sau khi lease được cấp, đồng thời chặn thundering herd.

Dữ liệu không được phép cũ dù một lần thì không dùng cache cho quyết định đó.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| cache-aside | /kæʃ əˈsaɪd/ | app tự đọc cache, miss thì đọc DB rồi nạp | "We use cache-aside, so the application decides what goes into Redis." |
| write-around | /raɪt əˈraʊnd/ | ghi thẳng DB, vô hiệu hoá cache | "Writes go around the cache: we update the database and delete the key." |
| hit rate | /hɪt reɪt/ | tỉ lệ đọc trúng cache | "Going from 95 to 99 percent hit rate cut database load fivefold." |
| invalidation | /ɪnˌvælɪˈdeɪʃn/ | vô hiệu hoá dữ liệu cache | "Invalidation runs after commit, never inside the transaction." |
| interleaving | /ˌɪntəˈliːvɪŋ/ | cách các bước của nhiều request đan xen | "In this interleaving the reader sets the cache after the delete." |
| tombstone | /ˈtuːmstəʊn/ | bản ghi đánh dấu đã xoá | "The writer leaves a tombstone with the new version instead of a plain delete." |
| change data capture | /tʃeɪndʒ ˈdeɪtə ˈkæptʃə/ | bắt thay đổi từ log của DB | "CDC from the binlog catches changes made outside the application too." |
| replication lag | /ˌreplɪˈkeɪʃn læɡ/ | độ trễ của replica | "Reading from a lagging replica on a miss repopulated the old value." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
