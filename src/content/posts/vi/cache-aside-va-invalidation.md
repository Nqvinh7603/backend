---
title: "Cache-aside, write-around và bài toán lệch dữ liệu cache–DB"
description: "Cache nằm ở đâu, đo bằng gì, các chiến lược đọc/ghi, vì sao invalidation khó, và case study ba lần thử: update hay delete cache, thứ tự nào, race nào còn sót và cách đóng nó bằng TTL, retry, CDC, version."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [cache-aside, write-around, cache-invalidation, race-condition, cdc, ttl]
---

> Cụm bài **Cache**: **1. Cache-aside và invalidation** · [2. Sự cố cache: avalanche, breakdown, penetration](/posts/su-co-cache-avalanche-breakdown-penetration) · [3. Review code distributed lock bằng Redis](/posts/redis-distributed-lock-review)

:::summary
```mermaid
sequenceDiagram
  participant A as App
  participant C as Redis
  participant D as DB
  A->>C: GET (miss)
  A->>D: SELECT
  A->>C: SET key EX ttl
  Note over A,D: Ghi: commit DB, rồi DEL key
```

- Hit rate 95% lên 99%: latency gần như không đổi, tải DB giảm **5 lần**.
- Combo phổ biến nhất: đọc **cache-aside**, ghi DB rồi **xoá** key, kèm TTL.
- Writer xoá key, không ghi giá trị: hai writer có thể `SET` ngược thứ tự với DB.
- Xoá **sau commit**, không phải trong `@Transactional`; xoá trước thì lệch suốt lần ghi DB.
- DB và Redis không có transaction chung: `DEL` có thể lỗi, cần retry, outbox hoặc CDC.

**Đọc tiếp nếu:** bạn sắp thêm Redis trước một bảng hay đổi, hoặc người dùng báo "sửa rồi mà F5 vẫn thấy cũ".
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
Đổi listener thành `@EventListener` thường (xoá trong transaction, tức trước commit), thêm `Thread.sleep(5000)` cuối `transfer` và gọi `GET` balance trong lúc đó. Reader miss, nạp lại số cũ 1000.00 (transfer chưa commit): transfer xong API vẫn trả 1000.00, DB là 900.00, TTL còn 56 giây.

### Agent hỏi lại bạn
- Vì sao writer xoá key chứ không `SET` số dư mới?
- Xoá sau commit còn race nào, vì sao hiếm, cái gì chặn trên?
- Có dùng số dư trong cache để kiểm tra đủ tiền khi chuyển không?
::::

## 1. Vấn đề

Redis đưa API hồ sơ từ 80 ms xuống 5 ms. Rồi khách sửa tuổi 33 thành 34, F5 vẫn thấy 33, mười phút sau mới đúng. Câu hỏi của bài: khi dữ liệu đổi, làm sao để cache không nói dối, hoặc nói dối tối đa bao lâu.

## 2. Ý chính

**Cache-aside**: app tự đọc cache, miss thì đọc DB rồi ghi cache có TTL. Ghi thì **commit DB trước, xoá key sau**. Vì sao xoá mà không update: hai writer `SET` giá trị có thể tới Redis ngược thứ tự với DB, còn `DEL` không mang giá trị nên thứ tự nào cũng đúng.

| Thứ tự ghi | Khoảng lệch | Với key nóng |
| --- | --- | --- |
| Update cache rồi DB, hoặc DB rồi update cache | tới hết TTL khi có hai writer | dễ gặp |
| Xoá cache, rồi ghi DB | cả lần ghi DB: reader miss nạp lại bản cũ | gần như chắc chắn |
| **Commit DB, rồi xoá cache** | chỉ khi reader đọc DB **trước** commit và `SET` **sau** `DEL` | hiếm, TTL chặn trên |

### 2.1 Chọn chiến lược nào?

| Chiến lược | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Cache-aside + xoá sau commit | dữ liệu nghiệp vụ: sản phẩm, hồ sơ | quyết định cần số chính xác (số dư khi rút tiền) |
| Write-back (ghi cache, flush DB theo lô) | counter, lượt xem, last-seen | số dư, đơn hàng |
| Local cache (Caffeine) | danh mục nhỏ ít đổi: tỉnh/thành, config | dữ liệu đổi theo request của người khác |
| Không cache | dữ liệu phải đúng tuyệt đối | |

### 2.2 Còn những khe nào?

- **`DEL` lỗi** (timeout, failover, pod bị kill): cache giữ bản cũ tới hết TTL. Retry, hoặc **outbox** (ghi key cần xoá cùng transaction), hoặc **CDC** (Debezium đọc binlog/WAL rồi xoá).
- **Nạp từ read replica** đang trễ: xoá đúng thứ tự vẫn nạp lại bản cũ. Nạp từ primary khi miss.
- **Race hiếm của reader chậm**: không chịu được thì thêm xoá lần hai sau vài trăm ms, hoặc version + tombstone.

## 3. Trong Java

```java
public Customer find(long id) {
    String key = "customer:v1:" + id;
    Customer cached = redis.get(key);                    // timeout ngắn: Redis chết vẫn chạy
    if (cached != null) return cached;
    Customer c = repo.findById(id).orElseThrow();        // đọc primary, không đọc replica
    redis.set(key, c, Duration.ofMinutes(10).plusSeconds(rnd.nextInt(60)));  // TTL có jitter
    return c;
}

@Transactional
public void updateAge(long id, int age) {
    repo.updateAge(id, age);
    events.publishEvent(new CustomerChanged(id));        // chưa xoá ở đây: chưa commit
}

@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void evict(CustomerChanged e) {
    retry.run(() -> redis.delete("customer:v1:" + e.id()));
}
```

Ngôn ngữ khác: Go và Node.js không có hook commit sẵn; gọi `DEL` sau `tx.Commit()` thành công, hoặc dùng outbox.

## 4. Làm việc với AI

**Giao cho AI:** viết lớp cache-aside, test tích hợp với Testcontainers Redis, cấu hình connector CDC.

**Tự kiểm trong code AI viết:**

- [ ] Writer `DEL` key, không `SET` giá trị mới.
- [ ] Lệnh xoá chạy sau commit (`AFTER_COMMIT`, `afterCommit`), không nằm giữa `@Transactional`.
- [ ] Mọi key có TTL, có jitter để không hết hạn cùng lúc.
- [ ] Redis client có timeout ngắn; Redis lỗi thì đọc DB, không trả 500.
- [ ] Đường miss đọc primary; có retry hoặc outbox cho lệnh xoá.

## 5. Bài tập

### Bài 1: Tìm race trong code AI viết

Code dưới thỉnh thoảng làm trang sản phẩm hiện giá cũ hàng giờ. AI ghi "đã xoá cache khi đổi giá". Tìm nguyên nhân và sửa.

```java
@Transactional
public void updatePrice(long id, BigDecimal price) {
    redis.delete("product:" + id);
    productRepository.updatePrice(id, price);
    auditService.record(id, price);   // gọi HTTP sang service khác, ~300 ms
}
// key product:* được set không kèm TTL
```

::::deep[Lời giải Bài 1]
Ba lỗi cộng hưởng:

- Xoá **trước** khi ghi DB và trước commit: khoảng lệch kéo dài suốt transaction, gồm cả 300 ms HTTP. Reader nào miss trong đó nạp giá cũ.
- Key không có TTL nên giá cũ sống tới lần sửa giá sau.
- Lời gọi HTTP trong transaction làm transaction dài ra, giữ row lock lâu.

Sửa: ghi DB, publish event, xoá ở `AFTER_COMMIT` có retry; TTL cho mọi key; đưa audit ra khỏi transaction (hoặc qua outbox).
::::

### Bài 2: Chọn chiến lược cho từng loại dữ liệu

Sàn thương mại điện tử có (a) danh sách tỉnh/thành, (b) chi tiết sản phẩm (giá đổi vài lần một ngày), (c) lượt xem sản phẩm, (d) số dư ví. Chọn chiến lược và TTL.

::::deep[Lời giải Bài 2]
| Dữ liệu | Chiến lược | TTL |
| --- | --- | --- |
| Tỉnh/thành | local cache, nạp lúc khởi động | vài giờ |
| Chi tiết sản phẩm | cache-aside + xoá sau commit, CDC nếu nhiều đường ghi | 5–15 phút, có jitter |
| Lượt xem | write-back: `INCR` trên Redis, job flush xuống DB mỗi phút | không |
| Số dư ví | không dùng cache để quyết định; chỉ hiển thị | 0–5 giây |
::::

## Tóm tắt

- Hit rate 95% lên 99% giảm tải DB 5 lần.
- Writer xoá key, không `SET` giá trị mới.
- Commit DB trước, xoá sau, kèm TTL; xoá trong `@Transactional` là xoá trước commit.
- Nạp từ replica trễ vẫn đưa bản cũ vào cache.
- `DEL` có thể lỗi: retry, outbox hoặc CDC.

Đọc thêm: [Sự cố cache: avalanche, breakdown, penetration](/posts/su-co-cache-avalanche-breakdown-penetration).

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
