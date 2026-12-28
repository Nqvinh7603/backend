---
title: "Cache-aside: sửa dữ liệu rồi mà trang vẫn hiện số cũ"
description: "Đặt Redis trước database thì API nhanh hẳn, rồi khách sửa hồ sơ xong F5 vẫn thấy số cũ. Bài này đi từ lỗi đó tới cách ghi an toàn: commit trước, xoá key sau, và những khe vẫn còn sót."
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
Đọc thì hỏi Redis trước, không có mới đọc database rồi cất lại kèm TTL. Ghi thì commit database xong mới xoá key, đừng ghi giá trị mới vào cache. Lệnh xoá vẫn có thể lỗi vì database và Redis không chung transaction, nên cần thử lại và luôn có TTL chặn phía sau.
:::

::::sheet
### Hit rate quyết định tải còn lại của database
**Hit rate** là tỉ lệ lượt đọc trúng cache. Gọi tỉ lệ đó là h thì database còn phải chịu `(1 − h) × lượt đọc`, nên hit rate tăng từ 95% lên 99% làm tải giảm 5 lần.

```mermaid
flowchart TD
  R["10.000 req/s đọc"] --> C["Cache: 1 ms"]
  C -- "hit 95%: lọt 500 query/s" --> D[("DB: 20 ms")]
  C -- "hit 99%: lọt 100 query/s" --> D
```

### Đọc dữ liệu theo cache-aside
Với **cache-aside**, app hỏi cache trước, không có thì đọc DB rồi cất kết quả vào cache kèm TTL. Khi Redis hỏng, app vẫn đọc được từ DB.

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

### Xoá key khi cập nhật để tránh race condition
Nếu hai request cùng `SET` giá trị mới, thứ tự ghi vào cache có thể ngược với thứ tự ghi vào DB. Lệnh `DEL` không mang giá trị nên chạy theo thứ tự nào cũng đúng.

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

### Commit database trước, xoá key sau
Nếu xoá key trước khi commit, một lượt đọc chen vào giữa sẽ cất lại bản cũ. Xoá sau commit thì hiếm khi lệch, và chỉ lệch tới hết TTL.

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

### Xử lý khi lệnh DEL lỗi: retry, outbox hoặc CDC
DB và Redis không có transaction chung. Nếu `UPDATE` thành công mà `DEL` lỗi, cache giữ bản cũ đến hết TTL, nên phải có cách thử lại.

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
- Cách mặc định là đọc cache-aside, ghi DB rồi xoá key (write-around), kèm TTL.
- Write-back hợp với lượt xem, không dùng cho số dư hay đơn hàng.
- Xoá key hai lần làm race hiếm hơn nhưng không hết hẳn.
- Khi duyệt rút tiền, đọc số dư từ database.
### Điểm phỏng vấn
- Nên ghi đè hay xoá key? → Xoá, vì thứ tự nào cũng đúng.
- Xoá key trước hay sau khi ghi DB? → Sau khi commit, kèm TTL.
- Xoá key bị lỗi thì sao? → Thử lại, dùng outbox hoặc CDC, luôn có TTL.
### Lỗi thường gặp
- Xoá key trong method `@Transactional`, tức là xoá trước khi commit.
- Nạp cache từ replica đang trễ nên cất lại bản cũ.
- Key không có TTL, lệnh xoá lỗi thì sai tới lần sửa sau.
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

API hồ sơ khách hàng mất 80 ms. Bạn đặt Redis phía trước, còn 5 ms. Rồi một khách sửa tuổi từ 33 thành 34, bấm F5 vẫn thấy 33. Mười phút sau F5 lại thì đúng, dù chẳng ai sửa gì thêm.

## Vì sao cache-aside trả dữ liệu cũ sau khi cập nhật

App đang đọc theo kiểu cache-aside: hỏi Redis trước, có thì trả luôn. Không có (cache miss) thì đọc database, cất kết quả vào Redis kèm hạn sống (TTL) mười phút, rồi trả về. Khi khách sửa tuổi, code chỉ ghi vào database. Redis vẫn giữ số 33 cho tới khi key hết hạn, nên F5 vẫn thấy 33.

Vậy lúc ghi cũng phải xử lý key trong cache. Dòng cuối trong hình là bước còn thiếu:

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

Bước này chỉ có một dòng code, nhưng dễ sai ở hai điểm là làm gì với key và làm vào lúc nào.

## Cập nhật dữ liệu thì xoá key, đừng SET giá trị mới

Nhiều người sẽ nghĩ tới việc `SET` luôn số 34 vào Redis. Khi chỉ có một người sửa thì cách này đúng. Khi hai request cùng sửa thì có thể sai: request đầu ghi 34, request sau ghi 35, database giữ 35. Nhưng lệnh `SET` của request đầu tới Redis sau cùng, và cache giữ 34 cho tới hết TTL.

`DEL` không mang theo giá trị nào. Hai lệnh xoá tới theo thứ tự nào thì key cũng trống, và lượt đọc sau sẽ lấy số đúng từ database.

## Xoá key sau khi commit với @TransactionalEventListener

Nếu xoá key trước rồi mới ghi database, một lượt đọc chen vào giữa sẽ thấy key trống, đọc ra 33 và cất lại 33. Với key có nhiều người đọc, gần như lần sửa nào cũng gặp lỗi này.

Đặt lệnh xoá sau lệnh `UPDATE` mà cả hai nằm trong một method `@Transactional` thì vẫn là lỗi đó. Lúc xoá, transaction chưa commit, nên người khác vẫn đọc ra 33. Phải đợi commit:

```java
public Customer find(long id) {
    String key = "customer:v1:" + id;
    Customer cached = redis.get(key);                    // lỗi hay quá giờ thì trả null, coi như miss
    if (cached != null) return cached;
    Customer c = repo.findById(id).orElseThrow();        // đọc primary, không đọc replica
    redis.set(key, c, Duration.ofMinutes(10).plusSeconds(rnd.nextInt(60)));  // cộng ngẫu nhiên để không hết hạn cùng lúc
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

`redis` ở đây là một lớp bọc mỏng do bạn viết, bắt lỗi khi đọc và ghi cache rồi coi như cache miss. Nhớ đặt timeout ngắn: client Lettuce mặc định chờ tới 60 giây, nên Redis treo là API treo theo dù database vẫn khoẻ.

Để ý thêm: publish event khi không có transaction nào đang chạy thì listener bị bỏ qua mà không báo gì, nên quên `@Transactional` ở `updateAge` là lỗi F5 quay lại. Phần thử lại chỉ nên hai ba lần, vì người dùng đang chờ response.

## Race condition còn lại, replica trễ và lệnh DEL lỗi

Xoá đúng thứ tự rồi vẫn còn một race condition hiếm gặp. Một lượt đọc bị miss, đọc ra 33 ngay trước khi bạn commit, rồi chậm lại và cất 33 vào Redis sau lệnh `DEL`. Khi đó cache sai tối đa khoảng mười phút, tới lúc hết TTL. Nếu dữ liệu không được phép sai lâu như vậy thì xoá thêm lần nữa sau vài trăm mili giây, hoặc lưu kèm version để bản cũ không đè được bản mới.

Đọc từ replica thì lỗi này dễ xảy ra hơn nhiều. Nếu replica trễ một giây, lượt đọc ngay sau khi xoá key vẫn lấy về bản cũ rồi cất vào cache. Khi miss, hãy đọc từ primary.

Trường hợp cuối là lệnh `DEL` không tới được Redis vì mạng rớt, Redis đang failover hoặc pod bị kill ngay sau commit. App một service thì thử lại cộng với TTL là đủ để bắt đầu. Đã có sẵn bảng outbox thì ghi key cần xoá vào đó, cùng transaction với `UPDATE`, để pod chết thì key đó vẫn được xoá sau. Khi nhiều service cùng ghi một bảng, dùng CDC, chẳng hạn Debezium đọc log của database rồi xoá key, khỏi phải đi sửa từng chỗ ghi.

## Dữ liệu nào nên dùng cache-aside

Cache-aside hợp với dữ liệu đọc nhiều, sửa ít và được phép cũ vài phút, như sản phẩm, hồ sơ, bài viết. Để biết nó có ích không, nhìn hit rate, tức tỉ lệ lượt đọc trúng cache. Với 10.000 lượt đọc mỗi giây, hit rate 95% để lọt 500 query xuống database, 99% chỉ để lọt 100.

Danh mục nhỏ gần như không đổi, như tỉnh thành, thì để hẳn trong RAM của app bằng Caffeine. Lượt xem thì cộng dồn trong Redis rồi định kỳ ghi xuống database, chấp nhận mất một ít nếu Redis chết. Còn số dư lúc duyệt rút tiền thì đọc thẳng database.

Khi cache đã chạy đúng, việc tiếp theo là chuyện nó hỏng hoặc hết hạn hàng loạt, có ở bài [Sự cố cache](https://steelreed.com/posts/su-co-cache-avalanche-breakdown-penetration/).

## Bài tập

### Bài 1: Tìm race condition trong code xoá cache khi đổi giá

Trang sản phẩm thỉnh thoảng hiện giá cũ hàng giờ liền. AI viết đoạn dưới và ghi chú "đã xoá cache khi đổi giá". Tìm nguyên nhân và sửa.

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
Có ba lỗi cộng vào nhau:

- Key bị xoá trước khi ghi database và trước commit. Lượt đọc nào rơi vào khoảng đó sẽ cất lại giá cũ.
- Lời gọi HTTP 300 ms nằm trong transaction, làm khoảng đó dài ra và giữ khoá dòng lâu hơn.
- Key không có TTL, nên giá cũ sống tới lần đổi giá sau.

Sửa: ghi database, publish event, xoá key ở `AFTER_COMMIT` có thử lại. Đặt TTL cho mọi key. Đưa phần audit ra ngoài transaction hoặc qua outbox.
::::

### Bài 2: Chọn cách cache và TTL cho từng loại dữ liệu

Một sàn thương mại điện tử có (a) danh sách tỉnh thành, (b) chi tiết sản phẩm, giá đổi vài lần một ngày, (c) lượt xem sản phẩm, (d) số dư ví. Mỗi thứ bạn cache thế nào, TTL bao lâu?

::::deep[Lời giải Bài 2]
- Tỉnh thành: cache trong RAM của app, nạp lúc khởi động, TTL vài giờ.
- Chi tiết sản phẩm: cache-aside, xoá key sau commit, TTL 5 tới 15 phút có cộng ngẫu nhiên. Nhiều nơi cùng ghi thì thêm CDC.
- Lượt xem: `INCR` trên Redis, mỗi phút một job ghi xuống database. Không đặt TTL.
- Số dư ví: chỉ cache để hiển thị, tối đa 5 giây. Quyết định cho rút tiền thì đọc database.
::::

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
