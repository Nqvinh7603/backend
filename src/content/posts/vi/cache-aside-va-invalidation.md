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

Thêm Redis trước database có thể đưa một API từ 80 ms xuống 5 ms, và cũng mang đến một loại bug mới: người dùng sửa tuổi từ 33 lên 34, F5 vẫn thấy 33, mười phút sau mới đúng. Bài này đi từ "cache là gì, nằm ở đâu" đến câu hỏi khó hơn: **khi dữ liệu thay đổi, làm sao để cache không nói dối**, và nếu có nói dối thì tối đa bao lâu.

Cách Redis lưu dữ liệu, xoá key hết hạn, persistence, replication và Cluster được giải thích ở [cụm bài Redis](/posts/redis-ben-trong-vi-sao-nhanh).

Nên đọc trước: [Transaction, isolation level và locking](/posts/transaction-isolation-locking), vì phần lớn bài này là phân tích race condition giữa các request đồng thời.

## 1. Cache là gì và đo bằng gì

**Cache** là một thành phần (phần cứng hoặc phần mềm) giữ tạm dữ liệu để những lần đọc sau nhanh hơn. Thứ nằm trong cache là **bản sao** dữ liệu ở nguồn (một dòng `customer`) hoặc **kết quả của một phép tính** trước đó (tổng đơn hôm nay, trang kết quả tìm kiếm). Cách nói hay gặp: *cache là tấm khiên của database*: DB khó scale ngang và đắt, cache hấp thụ phần lớn lượt đọc.

Cache luôn là trade-off: **hiệu năng vs chi phí** và **hiệu năng vs nhất quán**.

Cache chỉ đáng tiền với **dữ liệu nóng**: một phần nhỏ dữ liệu nhận phần lớn lượt đọc (nguyên tắc 80/20). **Hit rate** là chỉ số quan trọng nhất. Với hit rate `h`:

```
latency trung bình ≈ t_cache + (1 − h) × t_db
tải xuống DB        = (1 − h) × tổng lượt đọc
```

Với `t_cache = 1 ms`, `t_db = 20 ms`, 10.000 req/s: hit rate 95% cho latency 2 ms và 500 query/s xuống DB; 99% cho 1,2 ms và 100 query/s. Latency chỉ giảm 0,8 ms nhưng tải DB giảm **5 lần**. Vì vậy khi hit rate tụt (deploy đổi format key, xoá nhầm cả cache), thứ chết trước là DB.

:::til[Cache khác buffer]{level=junior}
**Cache** giữ bản sao để **đọc lại nhiều lần**; mất cache chỉ làm chậm. **Buffer** là vùng chứa tạm dữ liệu **đang trên đường** sang thành phần khác, hoạt động như hàng đợi: ghi vào, lấy ra một lần (buffer ghi log, socket buffer, batch của Kafka producer). Mất buffer là mất dữ liệu.
:::

## 2. Cache nằm ở đâu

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

Đây là một nửa lý do invalidation khó: dữ liệu có thể nằm cùng lúc ở bốn lớp, mỗi lớp hết hạn theo cách riêng, và HTTP cache phía client thì không ai xoá được. (MySQL đã bỏ hẳn *query cache* từ 8.0 cũng vì invalidation: mỗi lần ghi bảng phải xoá mọi kết quả liên quan dưới một mutex toàn cục.)

## 3. Chiến lược đọc

Trước khi hỏi "lưu dữ liệu thế nào", hỏi "**dữ liệu được truy cập thế nào**". Có hai loại thao tác, đọc và ghi, nên chiến lược cache chia theo hai phía đó.

- **Read-through**: app chỉ nói chuyện với cache; khi miss, chính thư viện cache gọi loader đọc DB rồi lưu (Caffeine `LoadingCache`, `@Cacheable` của Spring nhìn từ phía app).
- **Cache-aside (read-aside)**: app tự làm cả năm bước, cách dùng Redis phổ biến nhất.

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

Cache-aside **chịu được cache hỏng** (Redis chết thì đọc DB) và cho **mô hình dữ liệu linh hoạt** (cache một DTO đã join 3 bảng). Đổi lại, logic nằm trong app và có **cửa sổ lệch dữ liệu** giữa lúc đọc DB và lúc ghi cache (mục 6).

Cài đặt với Spring Boot 3, tự xử lý lỗi cache để "chịu được cache hỏng" là thật:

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
Cache-aside chỉ chịu được Redis hỏng khi lỗi đến **nhanh**. Nếu Redis treo (mạng chập chờn, đang failover), mỗi request chờ đến command timeout rồi mới rơi về DB; Lettuce mặc định 60 giây. Với 200 thread Tomcat, vài giây là cạn pool và cả service đứng dù DB vẫn khoẻ. Đặt `spring.data.redis.timeout` vài chục đến vài trăm ms, `connect-timeout` ngắn, và dùng circuit breaker để bỏ qua cache khi Redis đang lỗi.
:::

## 4. Chiến lược ghi

- **Write-through**: ghi cache và DB đồng bộ, xong cả hai mới trả về.
- **Write-back**: ghi cache, trả về ngay, flush xuống DB sau theo lô.
- **Write-around**: ghi thẳng DB rồi **vô hiệu hoá** cache (thường bất đồng bộ). Tách rời cache và DB, nhưng dữ liệu vừa ghi nhiều vừa đọc nhiều sẽ miss liên tục.

Write-back đến từ kiến trúc máy tính (CPU ghi vào cache rồi mới đẩy xuống RAM).

:::tradeoff[Write-through, write-back hay write-around]{level=mid}
- **Write-through**: khi đọc ngay sau ghi là phổ biến và phải thấy bản mới, chấp nhận ghi chậm thêm một round-trip. Vẫn có race nếu hai writer song song.
- **Write-back**: cho dữ liệu ghi rất dày, mất một ít không sao (counter, like, last-seen). Không dùng cho số dư, đơn hàng.
- **Write-around + cache-aside**: mặc định hợp lý cho dữ liệu nghiệp vụ, DB vẫn là nguồn sự thật. Giá: phải lo invalidation và chấp nhận vài ms đến vài giây dữ liệu cũ.
:::

## 5. Vấn đề chung: lệch dữ liệu và invalidation

Mọi chiến lược trên chung một vấn đề: **cache nói Age=26 trong khi DB đã là 27**. Cách chữa là **cache invalidation**, loại bỏ dữ liệu không còn đúng. Bốn kiểu:

- **Time-based**: TTL, tự hết hạn.
- **Command-based**: ghi xong thì app update hoặc delete key.
- **Event-based**: nghe sự kiện thay đổi (event, CDC) rồi xoá.
- **Group-based**: xoá cả nhóm theo tag hoặc prefix.

Vì sao khó: **thời điểm** (TTL bao lâu?), **đồng thời** (race), **quan hệ dữ liệu** (một `product` nằm trong key chi tiết, các trang danh sách, kết quả search), **cache ở khắp nơi**, và **khó tìm nguyên nhân** (lỗi phụ thuộc thứ tự thời gian rồi tự hết sau TTL).

:::pitfall[Xoá theo nhóm bằng `KEYS prefix*` làm treo Redis]{level=mid}
`KEYS` duyệt toàn bộ keyspace trong một lệnh trên thread duy nhất của Redis, nên với vài triệu key mọi client khác bị chặn hàng trăm ms trở lên. Thay bằng `SCAN` theo lô, một Set chứa các key của nhóm (tag set), hoặc **namespace có version**: key là `shop:7:v{n}:page:3`, muốn "xoá" cả nhóm chỉ cần `INCR shop:7:ver`; key cũ không ai đọc nữa và tự hết TTL.
:::

## 6. Case study: ba lần thử sửa lệch dữ liệu

Bối cảnh: phía đọc đã chốt **cache-aside**. Phía ghi dùng **write-around với invalidation theo lệnh**, có hai lựa chọn: **update** (ghi giá trị mới vào cache) hoặc **delete** (xoá key). Mình viết một chương trình nhỏ phát lại từng thứ tự xen kẽ trên một "DB" và một "cache" bằng `HashMap` để kiểm từng kết luận dưới đây; mọi sơ đồ đều khớp với kết quả chạy.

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

Update trước hay sau đều có một interleaving làm lệch.

:::pitfall[Ghi giá trị mới vào cache sau khi ghi DB vẫn lệch khi có hai writer]{level=mid}
"Ghi DB xong rồi `SET` cache" trông an toàn, nhưng A (age=1) và B (age=2) có thể chạy: A ghi DB, B ghi DB, B `SET` cache=2, A `SET` cache=1. DB đúng là 2, cache sai là 1 đến hết TTL. Update cache trước thì ngược lại: DB sai. Hai hệ thống không có transaction chung thì thứ tự giữa chúng không được đảm bảo; phía writer nên xoá key chứ đừng ghi giá trị.
:::

### Lần thử 2: delete cache

Hai writer cùng ghi DB rồi xoá key, theo thứ tự nào cũng được: DB giữ bản ghi cuối (DB tự tuần tự hoá hai `UPDATE` bằng row lock), cache rỗng, lần đọc sau nạp lại đúng. **Delete idempotent và không mang giá trị**, nên hai lệnh xoá đổi chỗ không sao. Giữa các writer với nhau, delete đã an toàn.

Nhưng cache-aside có cả **reader**, và reader cũng ghi vào cache (bước 4). Lần thử 3 xét race writer–reader với combo **RA + DWA**: Read-Aside + Delete-Write-Around.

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

Cửa sổ **rộng**: cả thời gian câu `UPDATE` và transaction bao quanh nó.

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

Vẫn lệch, nhưng cần **đủ điều kiện cùng lúc**: key đang không có trong cache; reader đọc DB trước khi writer commit; writer làm xong cả `UPDATE` + commit + `DEL` **trong khoảng** giữa lúc reader đọc DB và lúc reader `SET`. Khoảng đó chỉ là một round-trip tới Redis (dưới 1 ms), còn một lần ghi DB có commit (fsync redo log/WAL) thường lâu hơn nhiều. Xác suất rất thấp.

### Đáp án

**Update DB trước, xoá cache sau**, kèm **TTL ngắn vừa phải** làm lưới an toàn nếu race hiếm đó xảy ra hoặc lần xoá bị lỗi. Đây là combo phổ biến nhất: cache-aside + write-around (delete).

:::tradeoff[Xoá cache trước hay sau khi ghi DB]{level=mid}
- **Xoá trước, ghi DB sau**: cửa sổ lệch bằng cả thời gian ghi DB (hàng chục ms); reader nào miss trong đó nạp giá trị cũ và giữ đến hết TTL. Gần như chắc chắn xảy ra với key nóng.
- **Commit DB trước, xoá sau**: chỉ lệch khi một lần ghi DB hoàn chỉnh lọt vào khe dưới 1 ms giữa lúc reader đọc DB và lúc reader `SET`. Hiếm, và có TTL chặn trên.
- Chọn commit trước, xoá sau, kèm TTL. Dữ liệu không chịu nổi cả cửa sổ hiếm đó thì thêm double delete, version, lease (mục 7), hoặc đừng cache nó.
:::

:::pitfall[Xoá cache bên trong `@Transactional` là xoá trước commit]{level=mid}
`repo.save(c); redis.delete(key);` trong method `@Transactional` trông như "ghi DB rồi xoá", nhưng `UPDATE` chưa commit khi `delete` chạy. Reader miss ngay sau đó đọc giá trị cũ (đã commit) và nạp lại, đúng kịch bản "xoá trước" với cửa sổ bằng phần còn lại của transaction. Xoá phải chạy **sau commit**: `@TransactionalEventListener(phase = AFTER_COMMIT)`, `TransactionSynchronization.afterCommit`, hoặc cache manager transaction-aware (`RedisCacheManager.builder(f).transactionAware()`, nó hoãn `put`/`evict` đến sau commit) nếu dùng `@CacheEvict`.
:::

Cài đặt đúng thứ tự với Spring: phía ghi publish event, việc xoá chạy sau commit.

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

:::pitfall[Đọc từ replica khi miss có thể nạp lại giá trị cũ dù đã xoá đúng thứ tự]{level=senior}
Nếu reader nạp cache từ **read replica**, "commit trên primary rồi xoá" không còn đủ: writer commit và xoá key, reader miss ngay sau đó nhưng replica còn trễ 200 ms nên trả giá trị cũ, reader nạp nó vào cache đến hết TTL. Race này xảy ra mỗi khi replication lag lớn hơn khoảng cách giữa hai request, không còn hiếm. Chữa: nạp cache từ primary, double delete với độ trễ lớn hơn lag, hoặc invalidation bằng CDC đọc từ chính replica đó.
:::

## 7. Vượt slide: đóng nốt khe hở còn lại

**Delayed double delete.** Writer xoá ngay sau commit, rồi **xoá lần nữa sau một khoảng trễ** lớn hơn thời gian một lần đọc DB cộng replication lag (vài trăm ms đến vài giây). Lần hai dọn giá trị cũ mà reader chậm vừa nạp. Chạy lần hai qua delay queue hoặc job, không `Thread.sleep` trong request. Nó thu hẹp cửa sổ chứ không xoá hẳn.

**Version + tombstone.** Mỗi dòng có cột `version` tăng mỗi lần ghi. Thay vì `DEL`, writer ghi một tombstone "đã vô hiệu ở version N" có TTL ngắn; reader chỉ được nạp nếu version nó đọc từ DB **không cũ hơn**. Điều kiện và ghi phải nguyên tử, nên dùng Lua:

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

**Lease.** Trong paper "Scaling Memcache at Facebook", khi miss memcache cấp cho client một **lease token**; client chỉ được `SET` kèm token đó, và nếu có `DELETE` trên key trong lúc ấy thì token bị huỷ, lệnh set bị từ chối. Lease còn giới hạn tần suất cấp token cho mỗi key, nên chặn luôn thundering herd khi key nóng hết hạn ([bài 2](/posts/su-co-cache-avalanche-breakdown-penetration)). Redis không có lease sẵn; tombstone + version là cách mô phỏng gần nhất.

:::tradeoff[TTL ngắn, double delete, version hay lease]{level=senior}
- **Chỉ TTL ngắn**: đơn giản nhất, chặn trên thời gian sai; đủ cho đa số dữ liệu hiển thị.
- **Delayed double delete**: thêm delay queue, đóng được race reader chậm và replication lag nếu delay đủ lớn; không tuyệt đối.
- **Version + tombstone (Lua)**: từ chối bản cũ một cách xác định; cần cột version và mọi đường nạp cache phải qua script.
- **Lease**: giải cả stale set lẫn thundering herd, nhưng cần cache server hỗ trợ hoặc tự xây.
- Dữ liệu tuyệt đối không được cũ (số dư dùng để quyết định rút tiền) thì đừng đọc từ cache khi ra quyết định.
:::

## 8. Sự cố 01: không có tính nguyên tử giữa DB và cache

Bối cảnh: khách hàng X sửa tuổi 33 → 34 rồi phàn nàn "phải một lúc sau mới thấy". Hệ thống dùng đúng cache-aside + write-around (delete), đúng thứ tự.

Nguyên nhân: `UPDATE` thành công nhưng `DEL` trên Redis **thất bại** (timeout, Redis đang failover, pod bị kill giữa chừng). DB và cache không có transaction chung, nên profile cũ nằm trong cache đến hết TTL.

Cách chữa:

1. **Retry** lệnh xoá (đồng bộ có backoff, hoặc qua queue).
2. **Outbox**: ghi dòng `cache_invalidation(key)` trong cùng transaction với `UPDATE`; job đọc outbox rồi xoá key.
3. **Đăng ký binlog/WAL (CDC)**: Debezium, Canal hoặc consumer tự viết đọc log thay đổi và xoá key tương ứng, kể cả thay đổi từ script hay admin sửa tay.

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
- **Retry trong app**: không thêm hạ tầng, nhưng mất nếu process chết giữa commit và lần xoá, và mọi đường ghi phải nhớ gọi xoá.
- **Outbox**: nguyên tử với transaction, chỉ cần một bảng và một job; vẫn phụ thuộc mọi đường ghi phải ghi outbox.
- **CDC**: bắt **mọi** thay đổi kể cả ngoài app, at-least-once, đúng thứ tự log. Giá: vận hành Debezium/Kafka, trễ thêm vài trăm ms, phải map thay đổi bảng sang các key phái sinh.
- Chọn: retry + TTL cho dữ liệu thường; outbox nếu đã có outbox cho event khác; CDC khi nhiều service hoặc nhiều đường ghi chạm vào dữ liệu được cache.
:::

:::pitfall[Replication slot của PostgreSQL bị bỏ quên làm đầy disk]{level=senior}
CDC trên PostgreSQL đọc WAL qua **logical replication slot** (`wal_level = logical`, plugin `pgoutput`). Slot giữ mọi WAL consumer chưa xác nhận; connector dừng vài ngày (hoặc bị xoá mà slot thì không) là WAL dồn đến khi disk primary đầy. Giám sát `pg_replication_slots`, đặt `max_slot_wal_keep_size` (PG 13+). MySQL không có slot: binlog bị xoá theo `binlog_expire_logs_seconds`, nên rủi ro ngược lại là connector dừng lâu hơn thời gian giữ binlog thì phải snapshot lại; và cần `binlog_format = ROW`.
:::

## Bài tập

### Bài 1: chọn chiến lược cho từng loại dữ liệu

Đề (diễn giải): sàn thương mại điện tử có (a) danh sách tỉnh/thành, (b) chi tiết sản phẩm (giá đổi vài lần một ngày), (c) lượt xem sản phẩm, (d) số dư ví. Chọn chiến lược và TTL.

| Dữ liệu | Chiến lược | TTL |
| --- | --- | --- |
| Tỉnh/thành | local cache (Caffeine), nạp lúc khởi động | vài giờ |
| Chi tiết sản phẩm | cache-aside + delete sau commit, CDC nếu nhiều đường ghi | 5–15 phút, có jitter |
| Lượt xem | write-back: `INCR` trên Redis, job flush xuống DB mỗi phút | không |
| Số dư ví | không dùng cache để quyết định; chỉ hiển thị với TTL rất ngắn | 0–5 giây |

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

Lời giải: ba lỗi cộng hưởng. Xoá **trước** khi ghi DB, lại còn trước commit, nên cửa sổ lệch kéo dài suốt transaction gồm cả lời gọi HTTP 300 ms; reader nào miss trong đó nạp giá cũ. Key không có TTL nên giá cũ sống đến lần sửa giá tiếp theo. Sửa: ghi DB, publish event, xoá ở `AFTER_COMMIT` có retry, đặt TTL cho mọi key, và đưa lời gọi audit ra khỏi transaction (hoặc qua outbox).

## Câu hỏi phỏng vấn

### Junior

:::interview[Cache-aside hoạt động thế nào?]{level=junior}
App đọc cache trước. Hit thì trả luôn. Miss thì đọc DB, ghi kết quả vào cache kèm TTL rồi trả về. Phía ghi thường là write-around: ghi DB rồi xoá key. Ưu: Redis hỏng thì vẫn đọc được DB, cache lưu được dạng khác bảng. Nhược: logic nằm trong app và có cửa sổ dữ liệu cũ.
:::

:::interview[Cache hit rate là gì và vì sao quan trọng?]{level=junior}
Tỉ lệ lượt đọc được cache phục vụ. Tải xuống DB bằng `(1 − hit rate) × lượt đọc`, nên từ 95% lên 99% giảm 5 lần tải DB. Hit rate cao khi dữ liệu có phân bố nóng (80/20). Hit rate tụt sau deploy thường là dấu hiệu đổi format key hoặc xoá nhầm cả cache.
:::

### Mid

:::interview[Khi dữ liệu thay đổi, nên update hay delete key trong cache? Vì sao?]{level=mid}
Delete. Ghi giá trị mới từ phía writer có race giữa hai writer: A ghi DB, B ghi DB, B set cache, A set cache, cache giữ giá trị của A trong khi DB là của B. Delete không mang giá trị và idempotent nên đổi chỗ vẫn đúng; lần đọc sau nạp lại từ DB. Delete còn tránh tốn công tính giá trị cho key có thể không ai đọc.
:::

:::interview[Ghi DB trước rồi xoá cache, hay xoá cache trước? Vì sao?]{level=mid}
Ghi DB (commit) trước, xoá sau. Xoá trước thì reader miss trong lúc DB đang ghi sẽ nạp giá trị cũ, cửa sổ bằng cả thời gian ghi. Ghi trước thì chỉ lệch khi một lần ghi DB hoàn chỉnh lọt vào khe rất nhỏ giữa lúc reader đọc DB và lúc reader set cache, rất hiếm vì thao tác cache nhanh hơn nhiều. Kèm TTL để chặn trên. "Sau" nghĩa là sau commit, không phải sau câu UPDATE trong transaction.
:::

:::interview[Write-through, write-back và write-around khác nhau thế nào?]{level=mid}
Write-through ghi cache và DB đồng bộ rồi mới trả về: cache luôn mới, ghi chậm hơn. Write-back ghi cache rồi trả về, flush DB sau: rất nhanh nhưng mất dữ liệu nếu cache chết, hợp cho counter. Write-around ghi DB rồi vô hiệu hoá cache: cache chỉ chứa thứ được đọc, nhưng dữ liệu ghi nhiều đọc nhiều sẽ miss liên tục.
:::

### Senior

:::interview[Ghi DB thành công nhưng xoá cache thất bại. Bạn đảm bảo invalidation thế nào?]{level=senior}
DB và cache không có transaction chung, nên làm cho việc xoá được thử lại đến khi thành công. Các mức: retry có backoff trong app (mất nếu process chết); outbox ghi "ý định xoá" trong cùng transaction rồi job xoá; CDC đọc binlog/WAL và xoá key, bắt cả thay đổi ngoài app. Luôn có TTL làm chặn trên. Với Postgres giám sát replication slot; với MySQL cần `binlog_format=ROW` và giữ binlog đủ lâu.
:::

:::interview[Đã ghi DB trước rồi xoá sau commit mà vẫn thấy dữ liệu cũ kéo dài. Bạn nghi ngờ gì?]{level=senior}
(1) Nạp cache từ read replica đang trễ. (2) Xoá thất bại im lặng (bắt exception rồi bỏ qua). (3) Còn lớp cache khác: local cache từng pod, CDN, HTTP cache của client. (4) Key phái sinh chưa được xoá. (5) Key không có TTL. Kiểm tra bằng metric invalidation, `TTL key`, và so thời điểm commit với thời điểm `SET` cuối của key.
:::

:::interview[Làm sao đóng hẳn race "reader chậm nạp giá trị cũ sau khi writer đã xoá"?]{level=senior}
Delayed double delete (xoá lần hai sau khoảng trễ lớn hơn thời gian đọc DB cộng replication lag; thu hẹp chứ không xoá hẳn cửa sổ). Version + tombstone bằng Lua, chỉ cho nạp nếu version đọc từ DB không cũ hơn version đã vô hiệu (xác định, cần cột version). Lease như memcache của Facebook, set bị từ chối nếu có delete sau khi lease được cấp, đồng thời chặn thundering herd. Dữ liệu không được phép cũ dù một lần thì không dùng cache cho quyết định đó.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| cache-aside | /kæʃ əˈsaɪd/ | app tự đọc cache, miss thì đọc DB rồi nạp | "We use cache-aside, so the application decides what goes into Redis." |
| write-around | /raɪt əˈraʊnd/ | ghi thẳng DB, vô hiệu hoá cache | "Writes go around the cache: we update the database and delete the key." |
| write-back | /raɪt bæk/ | ghi cache trước, flush DB sau | "Write-back is fine for view counters, not for balances." |
| hit rate | /hɪt reɪt/ | tỉ lệ đọc trúng cache | "Going from 95 to 99 percent hit rate cut database load fivefold." |
| invalidation | /ɪnˌvælɪˈdeɪʃn/ | vô hiệu hoá dữ liệu cache | "Invalidation runs after commit, never inside the transaction." |
| stale data | /steɪl ˈdeɪtə/ | dữ liệu cũ | "The TTL bounds how long we can serve stale data." |
| interleaving | /ˌɪntəˈliːvɪŋ/ | cách các bước của nhiều request đan xen | "In this interleaving the reader sets the cache after the delete." |
| tombstone | /ˈtuːmstəʊn/ | bản ghi đánh dấu đã xoá | "The writer leaves a tombstone with the new version instead of a plain delete." |
| change data capture | /tʃeɪndʒ ˈdeɪtə ˈkæptʃə/ | bắt thay đổi từ log của DB | "CDC from the binlog catches changes made outside the application too." |
| replication lag | /ˌreplɪˈkeɪʃn læɡ/ | độ trễ của replica | "Reading from a lagging replica on a miss repopulated the old value." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
