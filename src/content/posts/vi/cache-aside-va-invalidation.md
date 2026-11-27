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

Redis có thể đưa API từ 80 ms xuống 5 ms, và mang theo bug mới: sửa tuổi 33 thành 34, F5 vẫn thấy 33, mười phút sau mới đúng. Bài này trả lời: **khi dữ liệu đổi, làm sao để cache không nói dối**, hoặc nói dối tối đa bao lâu. Nên đọc trước [Transaction, isolation level và locking](/posts/transaction-isolation-locking); Redis bên trong ở [cụm bài Redis](/posts/redis-ben-trong-vi-sao-nhanh).

:::summary
- Hit rate 95% → 99%: latency giảm 0,8 ms, tải DB giảm **5 lần**.
- Combo phổ biến nhất: đọc **cache-aside**, ghi **write-around** (commit DB rồi **xoá** key), kèm TTL.
- Writer **xoá** key, không ghi giá trị: hai writer có thể `SET` ngược thứ tự với DB.
- Xoá **sau commit**, không phải trong `@Transactional`; xoá trước thì lệch suốt lần ghi DB.
- Race còn sót (reader chậm nạp bản cũ) rất hiếm; đóng bằng TTL, double delete, version + tombstone, lease.
- DB và Redis không có transaction chung: lần xoá có thể lỗi, cần retry, outbox hoặc CDC.
- Bẫy số 1: nạp cache từ replica đang trễ thì xoá đúng thứ tự vẫn nạp lại bản cũ.

**Hình dung:** cache là tờ ghi chú, DB là sổ cái: sửa sổ xong thì xé tờ ghi chú, đừng tự viết tờ mới.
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
- Double delete chỉ thu hẹp khoảng lệch, không đóng hẳn.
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

**Ý chính:** cache chỉ đáng tiền với dữ liệu nóng, và thước đo chính là hit rate.

Với hit rate `h`:

```
latency trung bình ≈ t_cache + (1 − h) × t_db
tải xuống DB        = (1 − h) × tổng lượt đọc
```

Ví dụ `t_cache = 1 ms`, `t_db = 20 ms`, 10.000 req/s:

| Hit rate | Latency trung bình | Query/s xuống DB |
| --- | --- | --- |
| 95% | 2 ms | 500 |
| 99% | 1,2 ms | 100 |

Latency gần như không đổi, tải DB giảm 5 lần. Hit rate tụt (deploy đổi format key, xoá nhầm cache) là DB chết trước.

:::til[Cache khác buffer]{level=junior}
Mất **cache** (bản sao để **đọc lại nhiều lần**) chỉ chậm; mất **buffer** (dữ liệu **đang trên đường**) là mất dữ liệu.
:::

::::deep[Vai trò và cái giá của cache]
- *Cache là tấm khiên của database*: DB đắt và khó scale ngang, cache hấp thụ phần lớn lượt đọc.
- Giá phải trả: **hiệu năng vs chi phí** và **hiệu năng vs nhất quán**.
- Dữ liệu nóng là phần nhỏ dữ liệu nhận phần lớn lượt đọc (80/20).
- Trong cache là **bản sao** dữ liệu nguồn (một dòng `customer`) hoặc **kết quả tính** (tổng đơn hôm nay, trang search).
- Buffer giống hàng đợi: buffer ghi log, socket buffer, batch của Kafka producer.
::::

## 2. Cache nằm ở đâu

**Ý chính:** một dữ liệu có thể nằm cùng lúc ở bốn lớp, mỗi lớp hết hạn theo cách riêng.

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

HTTP cache phía client thì không ai xoá được. Đây là một nửa lý do invalidation khó.

::::deep[Vì sao MySQL bỏ query cache]
MySQL bỏ *query cache* từ 8.0 cũng vì invalidation: mỗi lần ghi bảng phải xoá mọi kết quả liên quan dưới một mutex toàn cục. Bốn lớp: client, CDN/proxy, app, Redis.
::::

## 3. Chiến lược đọc

**Ý chính:** cache-aside, app tự làm cả năm bước, là cách phổ biến nhất với Redis.

| | Read-through | Cache-aside (read-aside) |
| --- | --- | --- |
| Ai nạp khi miss | Thư viện gọi loader (Caffeine `LoadingCache`, `@Cacheable`) | App tự đọc DB rồi ghi cache |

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

Cache-aside **chịu được Redis hỏng** (nếu timeout ngắn), cache được **mọi hình dạng dữ liệu** (DTO join 3 bảng), nhưng có **khoảng lệch** giữa đọc DB và ghi cache (mục 6).

::::deep[Code cache-aside với Spring Boot 3 và bẫy timeout của Redis client]
Read-through: app chỉ nói chuyện với cache (`@Cacheable` của Spring nhìn từ phía app). Trước khi hỏi "lưu thế nào", hỏi "**dữ liệu được truy cập thế nào**": đọc hay ghi. Với cache-aside, logic nằm trong app.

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

**Ý chính:** với dữ liệu nghiệp vụ, write-around + cache-aside là mặc định hợp lý.

:::tradeoff[Write-through, write-back hay write-around]{level=mid}
| Chiến lược | Cách ghi | Hợp với | Giá |
| --- | --- | --- | --- |
| **Write-through** | Ghi cache cùng lúc DB | Đọc ngay sau ghi phải thấy bản mới | Thêm một round-trip |
| **Write-back** | Ghi cache, flush DB theo lô | Counter, like, last-seen | Không dùng cho số dư, đơn hàng |
| **Write-around** | Ghi DB rồi xoá cache | Dữ liệu nghiệp vụ | Lo invalidation, cũ vài ms đến vài giây |
:::

::::deep[Chi tiết write-back và write-around]
- **Write-through** vẫn race nếu hai writer song song.
- **Write-back** hợp dữ liệu ghi rất dày, mất một ít không sao; trả về ngay; tên mượn từ CPU (ghi vào cache rồi mới đẩy xuống RAM).
- **Write-around**: DB là nguồn sự thật, chấp nhận vài ms đến vài giây dữ liệu cũ; tách rời cache và DB, thường xoá cache bất đồng bộ; dữ liệu vừa ghi nhiều vừa đọc nhiều sẽ miss liên tục.
::::

## 5. Vấn đề chung: lệch dữ liệu và invalidation

**Ý chính:** chiến lược nào cũng có lúc cache nói Age=26 khi DB đã là 27; chữa bằng cache invalidation.

| Kiểu invalidation | Cách làm |
| --- | --- |
| **Time-based** | TTL, key tự hết hạn |
| **Command-based** | Ghi xong thì app update hoặc delete key |
| **Event-based** | Nghe event, CDC rồi xoá |
| **Group-based** | Xoá cả nhóm theo tag hoặc prefix |

Khó vì thời điểm, race, **quan hệ dữ liệu** và lỗi **khó tìm** (tự hết sau TTL).

::::deep[Xoá theo nhóm: KEYS, SCAN, tag set và namespace có version]
- Thời điểm: TTL bao lâu? Quan hệ dữ liệu: một `product` nằm trong key chi tiết, trang danh sách, kết quả search. Lỗi phụ thuộc thứ tự thời gian rồi tự hết sau TTL.
- TTL là time to live.

:::pitfall[Xoá theo nhóm bằng `KEYS prefix*` làm treo Redis]{level=mid}
`KEYS` duyệt toàn bộ keyspace trong một lệnh trên thread duy nhất của Redis; với vài triệu key, mọi client khác bị chặn hàng trăm ms trở lên. Thay bằng `SCAN` theo lô, một Set chứa các key của nhóm (tag set), hoặc **namespace có version**: key là `shop:7:v{n}:page:3`, "xoá" cả nhóm chỉ cần `INCR shop:7:ver`; key cũ không ai đọc nữa và tự hết TTL.
:::
::::

## 6. Case study: ba lần thử sửa lệch dữ liệu

**Ý chính:** writer xoá chứ không update; "commit DB rồi xoá" chỉ lệch trong một race rất hiếm, nên đó là đáp án.

Ghi là write-around: **update** (ghi giá trị mới vào cache) hay **delete** (xoá key)?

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
Cập nhật sau thì cache sai đến hết TTL, trước thì DB sai: hai hệ thống không có transaction chung nên thứ tự không được đảm bảo.
:::

### Lần thử 2: delete cache

Hai writer, thứ tự nào cũng đúng: row lock tuần tự hoá hai `UPDATE`, **delete không mang giá trị**. Nhưng **reader** cũng ghi cache (bước 4).

### Lần thử 3: RA + DWA, writer đấu với reader

**Xoá trước, rồi update DB:** lệch suốt câu `UPDATE` và transaction quanh nó.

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

**Update DB trước, rồi xoá:** chỉ lệch khi `UPDATE` + commit + `DEL` **lọt giữa** lúc reader đọc DB và `SET`.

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

### Đáp án

**Update DB trước, xoá cache sau**, kèm **TTL ngắn vừa phải** làm lưới an toàn.

:::tradeoff[Xoá cache trước hay sau khi ghi DB]{level=mid}
| | Xoá trước, ghi DB sau | Commit DB trước, xoá sau |
| --- | --- | --- |
| Khoảng lệch | Cả lần ghi DB (hàng chục ms) | Khe dưới 1 ms của reader |
| Với key nóng | Gần như chắc chắn xảy ra | Hiếm, có TTL chặn trên |

Không chịu nổi cả khe hiếm đó thì thêm double delete, version, lease (mục 7), hoặc đừng cache.
:::

:::pitfall[Xoá cache bên trong `@Transactional` là xoá trước commit]{level=mid}
`repo.save(c); redis.delete(key);` chạy `delete` khi `UPDATE` chưa commit. Xoá **sau commit**: `@TransactionalEventListener(phase = AFTER_COMMIT)`, `TransactionSynchronization.afterCommit`, hoặc `RedisCacheManager.builder(f).transactionAware()` với `@CacheEvict`.
:::

:::pitfall[Đọc từ replica khi miss có thể nạp lại giá trị cũ dù đã xoá đúng thứ tự]{level=senior}
**Read replica** trễ 200 ms trả giá trị cũ cho reader miss ngay sau lần xoá. Chữa: nạp từ primary, double delete trễ hơn lag, hoặc CDC đọc từ chính replica đó.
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

::::deep[Vì sao race "commit trước" hiếm, và các chi tiết khác]
- Mọi sơ đồ trên khớp với một chương trình nhỏ phát lại từng thứ tự xen kẽ (interleaving) trên "DB" và "cache" bằng `HashMap`.
- Delete idempotent (làm hai lần như một); cache rỗng sau lần xoá, lần đọc sau nạp lại. Lần thử 3 là combo **RA + DWA** (Read-Aside + Delete-Write-Around); "xoá trước" có khoảng lệch **rộng**.
- Với "commit trước", writer phải làm xong cả `UPDATE` + commit + `DEL` trong khe đó; TTL còn đỡ cả lần xoá bị lỗi.
- Hai writer ghi giá trị: writer nên xoá key.
- Race "commit trước, xoá sau" cần đủ ba điều kiện: key đang không có trong cache, reader đọc DB trước khi writer commit, và writer lọt vào khe giữa lúc reader đọc DB và `SET`. Khe đó chỉ là một round-trip Redis (dưới 1 ms), còn một lần ghi có commit (fsync redo log/WAL) lâu hơn nhiều.
- Cache manager transaction-aware hoãn `put`/`evict` đến sau commit. Reader miss lúc xoá trong transaction nạp lại giá trị cũ.
- Race replica xảy ra mỗi khi replication lag (độ trễ replica) lớn hơn khoảng cách giữa hai request; "commit trên primary rồi xoá" không đủ.
::::

## 7. Đóng nốt khe hở còn lại

**Ý chính:** double delete chỉ thu hẹp khoảng lệch; version + tombstone và lease từ chối bản cũ một cách xác định.

:::tradeoff[TTL ngắn, double delete, version hay lease]{level=senior}
| Cách | Làm gì | Giá |
| --- | --- | --- |
| **Chỉ TTL ngắn** | Chặn trên thời gian sai; đủ cho dữ liệu hiển thị | Vẫn sai trong TTL |
| **Delayed double delete** | Xoá lần hai sau vài trăm ms đến vài giây | Delay queue, không tuyệt đối |
| **Version + tombstone** | Ghi tombstone "vô hiệu ở version N"; chỉ nạp version **không cũ hơn** | Cột `version`, nạp qua Lua |
| **Lease** | Miss thì nhận **lease token**; `SET` kèm token, `DELETE` huỷ token | Cache server phải hỗ trợ |

Số dư để duyệt rút tiền: đừng ra quyết định từ cache.
:::

::::deep[Lua cho version + tombstone, kết quả chạy và chi tiết lease]
- Double delete: khoảng trễ lớn hơn một lần đọc DB cộng replication lag; chạy lần hai qua delay queue hoặc job, không `Thread.sleep` trong request. Nó đóng race reader chậm và replication lag nếu delay đủ lớn.
- Version: mỗi dòng có cột `version` tăng mỗi lần ghi; thay vì `DEL`, writer ghi tombstone (dấu "đã xoá") có TTL ngắn. Cách này xác định.
- Lease đến từ paper "Scaling Memcache at Facebook": memcache cấp token khi miss. Redis không có lease sẵn; tombstone + version là cách mô phỏng gần nhất. Lease giải cả stale set lẫn thundering herd.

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

## 8. Sự cố 01: không có tính nguyên tử giữa DB và cache

**Ý chính:** `UPDATE` thành công nhưng `DEL` lỗi thì cache giữ bản cũ đến hết TTL; việc xoá phải được thử lại đến khi xong.

Khách sửa tuổi 33 → 34, "một lúc sau mới thấy": `DEL` đã **thất bại** (timeout, Redis failover, pod bị kill).

:::tradeoff[Retry trong app, outbox hay CDC để đảm bảo invalidation]{level=senior}
| Cách | Làm gì | Được | Mất |
| --- | --- | --- | --- |
| **Retry** | Có backoff, hoặc qua queue | Không thêm hạ tầng | Mất nếu process chết trước lần xoá |
| **Outbox** | Ghi `cache_invalidation(key)` cùng transaction; job xoá | Nguyên tử, một bảng một job | Mọi đường ghi phải ghi outbox |
| **CDC** | Debezium, Canal đọc binlog/WAL rồi xoá | Bắt **mọi** thay đổi, kể cả admin sửa tay | Vận hành Kafka, trễ vài trăm ms |

Retry + TTL cho dữ liệu thường; CDC khi nhiều service hoặc nhiều đường ghi chạm dữ liệu được cache.
:::

```mermaid
flowchart LR
  App[App] -->|UPDATE customer| DB[(DB)]
  DB -->|binlog / WAL| CDC[CDC connector<br/>Debezium]
  CDC -->|change event| K[[Kafka topic]]
  K --> Inv[Invalidator]
  Inv -->|DEL customer:v1:42<br/>retry đến khi được| R[(Redis)]
  App -->|cache-aside read| R
```

::::deep[Vận hành CDC: replication slot của PostgreSQL và binlog của MySQL]
- CDC là change data capture, đọc log thay đổi của DB; at-least-once, đúng thứ tự log, nhưng phải map thay đổi bảng sang key phái sinh.
- Retry trong app: mọi đường ghi phải nhớ gọi xoá; đồng bộ có backoff. Khách hàng X gặp lỗi dù hệ thống làm đúng thứ tự; Redis đang failover, pod bị kill giữa chừng.
- Outbox: job đọc outbox rồi xoá key; hợp khi đã có outbox cho event khác. CDC còn bắt thay đổi từ script; consumer tự viết cũng được; vận hành Debezium/Kafka.

:::pitfall[Replication slot của PostgreSQL bị bỏ quên làm đầy disk]{level=senior}
CDC trên PostgreSQL đọc WAL qua **logical replication slot** (`wal_level = logical`, plugin `pgoutput`). Slot giữ mọi WAL consumer chưa xác nhận; connector dừng vài ngày (hoặc bị xoá mà slot thì không) là WAL dồn đến khi disk primary đầy. Giám sát `pg_replication_slots`, đặt `max_slot_wal_keep_size` (PG 13+). MySQL không có slot: binlog bị xoá theo `binlog_expire_logs_seconds`, nên rủi ro ngược lại là connector dừng lâu hơn thời gian giữ binlog thì phải snapshot lại; và cần `binlog_format = ROW`.
:::
::::

## Bài tập

### Bài 1: chọn chiến lược cho từng loại dữ liệu

Đề: sàn thương mại điện tử có (a) danh sách tỉnh/thành, (b) chi tiết sản phẩm (giá đổi vài lần một ngày), (c) lượt xem sản phẩm, (d) số dư ví. Chọn chiến lược và TTL.

::::deep[Lời giải Bài 1]
| Dữ liệu | Chiến lược | TTL |
| --- | --- | --- |
| Tỉnh/thành | local cache (Caffeine), nạp lúc khởi động | vài giờ |
| Chi tiết sản phẩm | cache-aside + delete sau commit, CDC nếu nhiều đường ghi | 5–15 phút, có jitter |
| Lượt xem | write-back: `INCR` trên Redis, job flush xuống DB mỗi phút | không |
| Số dư ví | không dùng cache để quyết định; chỉ hiển thị với TTL rất ngắn | 0–5 giây |
::::

### Bài 2: tìm race trong đoạn code

Đề: đoạn code sau thỉnh thoảng làm trang sản phẩm hiển thị giá cũ hàng giờ. Tìm nguyên nhân và sửa.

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

- Xoá **trước** khi ghi DB, lại còn trước commit, nên khoảng lệch kéo dài suốt transaction, gồm cả lời gọi HTTP 300 ms; reader nào miss trong đó nạp giá cũ.
- Key không có TTL nên giá cũ sống đến lần sửa giá tiếp theo.
- Lời gọi audit nằm trong transaction làm transaction dài ra.

Sửa: ghi DB, publish event, xoá ở `AFTER_COMMIT` có retry, đặt TTL cho mọi key, và đưa lời gọi audit ra khỏi transaction (hoặc qua outbox).
::::

## Ghi nhớ

- [ ] Hit rate 95% → 99%: tải DB giảm 5 lần.
- [ ] Writer xoá key, không `SET` giá trị mới.
- [ ] Commit DB trước, xoá sau, kèm TTL; "xoá trước" lệch cả lần ghi DB.
- [ ] Xoá trong `@Transactional` là trước commit; dùng `AFTER_COMMIT`.
- [ ] Nạp từ replica trễ vẫn đưa bản cũ vào cache.
- [ ] `DEL` có thể lỗi: retry, outbox hoặc CDC; khe hiếm: double delete, version + tombstone, lease.

Đọc thêm cho thời AI: [Chi phí và độ trễ của LLM API](/posts/chi-phi-va-do-tre-llm-api), ngân sách token, cache prompt và batch.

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
