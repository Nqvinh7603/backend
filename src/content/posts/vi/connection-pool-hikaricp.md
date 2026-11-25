---
title: "Connection pool và HikariCP: bên trong, cấu hình và chọn kích thước"
description: "Vì sao cần connection pool, HikariCP chờ connection thế nào, các tham số quan trọng, chọn kích thước bằng Little's Law, PgBouncer transaction pooling, @Transactional giữ connection, virtual thread, pool của HTTP client và metric cần theo dõi, kèm thí nghiệm đo bằng số."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [connection-pool, hikaricp, pgbouncer, littles-law, virtual-threads]
---

Nhiều sự cố "DB chậm" ở app Spring thật ra là **chờ connection**: connection bị giữ quá lâu, hoặc quá nhiều instance cùng mở tới một DB. Bài này nói HikariCP cấp connection thế nào, đặt tham số ra sao và chọn kích thước pool bằng con số. Thí nghiệm: JDK 21.0.13, HikariCP 7.0.2, H2 2.3.232.

:::summary
- Mở connection PostgreSQL tốn TCP, TLS, xác thực và một **process** mới; pool trả giá đó một lần.
- Pool cạn: chờ tối đa `connectionTimeout` (mặc định 30 s) rồi ném `SQLTransientConnectionException`.
- Connection cần ≈ throughput × thời gian giữ (Little's Law): giữ ngắn quan trọng hơn pool to.
- Khởi đầu `(core của DB × 2) + số đĩa`; tổng mọi instance < `max_connections`.
- `maxLifetime` ngắn hơn mọi timeout của DB và mạng.
- Bẫy số 1: gọi HTTP trong `@Transactional` (200 task: 55 ms thành 1.100 ms).

**Hình dung:** pool là bãi 10 xe; ai mượn xe đi ăn trưa thì người chở hàng phải chờ, mua thêm xe không giúp khi đường (DB) đã kẹt.
:::

::::sheet
### Vì sao cần connection pool
Mở connection PostgreSQL tốn TCP, TLS, xác thực và **fork một process** ở server. Pool trả giá đó một lần rồi **cho mượn lại**.

| Cách làm (H2, loopback) | Mỗi lần |
| --- | --- |
| Mở mới + `SELECT 1` + đóng | 1,09–1,18 ms |
| Mượn từ HikariCP + trả | 0,042–0,048 ms |

### getConnection chờ thế nào
Thử lấy connection rảnh không khoá (CAS); hết thì **xếp hàng chờ** người khác trả, tối đa **`connectionTimeout`** (mặc định 30 giây).

```mermaid
flowchart TD
  A["getConnection"] --> B{"Có connection rảnh?"}
  B -->|có| R["Trả connection cho app"]
  B -->|không| C["Chờ trên SynchronousQueue"]
  C -->|có người trả| R
  C -->|hết connectionTimeout| X["SQLTransientConnectionException"]
```

### Chọn kích thước pool
Pool chỉ cần đủ cho số connection **đang bận** cùng lúc. Pool to hơn không nhanh hơn, chỉ dời hàng đợi vào trong DB.

- Khởi đầu: `(core của DB × 2) + số đĩa`, tính tổng
- **Little's Law**: 2.000 tx/giây × 5 ms = 10 connection bận
- Số instance × pool < `max_connections` (PostgreSQL mặc định 100)
- Quá nhiều instance: thêm PgBouncer

### Giữ connection càng ngắn càng tốt
`@Transactional` giữ connection tới khi commit. Gọi HTTP bên trong làm 200 task chậm từ **55 ms lên 1.100 ms**.

```java
@Transactional
public void pay(long orderId) {
  Order o = orders.findById(orderId)
      .orElseThrow();
  // HTTP 50 ms–30 s, vẫn giữ connection
  PaymentResult r = gateway.charge(o);
  o.markPaid(r.reference());
}
```

### Tham số và metric cần đặt
`maxLifetime` phải **ngắn hơn mọi timeout** của DB, LB, NAT; `keepaliveTime` giữ connection rảnh còn sống.

| Đặt / theo dõi | Gợi ý |
| --- | --- |
| `connectionTimeout` | 1–3 s, ngắn hơn timeout request |
| `minimumIdle` | Giữ bằng `maximumPoolSize` |
| `pending` | Cảnh báo khi > 0 kéo dài |
| `usage` p99 | Tăng: pool sắp cạn |

### Ghi nhớ
- Pool cạn thường do giữ lâu, không do pool nhỏ.
- Virtual thread: số connection thành chốt chặn chính.
- PgBouncer transaction mode: mọi thứ gắn session không tin được.
- Đặt `spring.jpa.open-in-view=false` cho API.
### Điểm phỏng vấn
- Pool bao nhiêu connection là đủ? → Little's Law, bắt đầu nhỏ, đo `pending`.
- Pool to hơn có nhanh hơn? → Không, DB bão hoà thì mọi query cùng chậm.
- Lỗi `Connection is not available`? → Tìm ai đang giữ connection, giữ bao lâu.
### Lỗi thường gặp
- Gọi HTTP trong `@Transactional`: connection bị giữ suốt lời gọi.
- `maxLifetime` dài hơn timeout NAT: pool đưa ra connection đã chết.
- Prepared statement qua PgBouncer transaction mode: lỗi `S_1 does not exist`.
::::

::::lab
**Nhiệm vụ:** Cho `POST /transfers` (Phase 1, `wallet-service`) gọi một bước kiểm tra ngân hàng giả chậm 500 ms, thấy pool HikariCP cạn khi gọi nó trong `@Transactional`, rồi sửa và đo lại.

**Tự viết:** `FakeBankClient.verify`, hai chỗ đặt lời gọi, lỗi `503`, test 50 request · **Được nhờ agent:** cấu hình pool, dữ liệu 100 account.

1. Đặt cho test `maximum-pool-size=10`, `connection-timeout=1000`, `leak-detection-threshold=2000`.
2. Viết `FakeBankClient.verify(long accountId)` ngủ 500 ms; gọi nó ở đầu method `@Transactional` rồi mới chuyển tiền.
3. Map `CannotCreateTransactionException` thành `503` kèm thông điệp của Hikari.
4. Bắn 50 request cùng lúc, account i → i+50 để không tranh khoá dòng; in status, số transfer, thời gian.
5. Sửa: gọi `verify` trước, transaction chỉ bọc phần SQL; chạy lại.

### Kết quả phải thấy
```text
bank inside @Tx        http={201=20, 503=30} transfers=20 wall=1266 ms
  503 detail: HikariPool-1 - Connection is not available, request timed out after 1007ms (total=10, active=10, idle=0, waiting=13)
bank before @Tx        http={201=50} transfers=50 wall=557 ms
```

### Thử phá
Viết endpoint đếm ledger bằng `dataSource.getConnection()` không `close()`, gọi 10 lần: pool `active=10 idle=0`; sau 2 giây Hikari log `Connection leak detection triggered ...` kèm `Apparent connection leak detected at ...LeakyReport.entryCount(LeakyReport.java:18)`, và transfer kế tiếp nhận `503 ... request timed out after 1002ms`.

### Agent hỏi lại bạn
- Pool 10, giữ 500 ms, timeout 1 s: vì sao đúng 20 request thành công?
- Tăng pool lên 50 có phải cách sửa không? Database trả giá gì?
- `leakDetectionThreshold` có trả connection về pool không?
::::


## 1. Vì sao cần connection pool

**Ý chính:** tạo connection thì đắt, dùng thì rẻ; pool mở sẵn rồi cho mượn lại.

| Bước khi mở connection PostgreSQL | Tốn gì |
| --- | --- |
| TCP + TLS | 2 RTT và CPU ([mạng cho backend](/posts/mang-may-tinh-cho-backend-tcp-dns-tls)) |
| Xác thực SCRAM-SHA-256 | Vài lượt trao đổi |
| Backend process | **fork** một process, vài MB; nên `max_connections` mặc định chỉ 100 |

| Đo 200 lần (H2, loopback) | Mỗi lần |
| --- | --- |
| Mở mới + `SELECT 1` + đóng | 1,09–1,18 ms |
| Mượn từ HikariCP + `SELECT 1` + trả | 0,042–0,048 ms |

Chênh ~25 lần ngay trên loopback, chưa tính TLS và fork.

## 2. HikariCP bên trong: getConnection chờ thế nào

**Ý chính:** thử lấy nhanh không khoá; hết thì xếp hàng chờ người khác trả, có hạn chót.

```mermaid
flowchart TD
  A[getConnection] --> B{Danh sách thread-local<br/>có connection rảnh?}
  B -- có, CAS thành công --> R[Kiểm tra còn sống nếu rảnh hơn 500 ms]
  B -- không --> C{Quét danh sách chung<br/>có connection rảnh?}
  C -- có --> R
  C -- không --> D[Báo cần thêm connection<br/>nếu total nhỏ hơn max]
  D --> E[Chờ trên SynchronousQueue<br/>tối đa connectionTimeout]
  E -- có người trả hoặc connection mới --> R
  E -- hết giờ --> X[SQLTransientConnectionException]
  R --> OK[Trả proxy connection cho ứng dụng]
```

| Cơ chế | Làm gì |
| --- | --- |
| Thread-local list | Thử trước connection thread vừa dùng; thường trúng |
| CAS | `NOT_IN_USE → IN_USE` nguyên tử, không lock |
| Handoff | Connection trả về đi thẳng cho người chờ qua `SynchronousQueue` |
| Kiểm tra sống | Rảnh quá 500 ms thì gọi `isValid()` |

Pool cạn (pool 2, cả hai đang bị giữ, `connectionTimeout=500`):

```text
SQLTransientConnectionException after 512 ms
E1 - Connection is not available, request timed out after 505ms (total=2, active=2, idle=0, waiting=0)
```

`active = total`: mọi connection đang bị mượn. Hỏi tiếp: ai đang giữ, giữ bao lâu.

::::deep[Đọc thêm: đoạn borrow của ConcurrentBag trong HikariCP 7.0.2]
```java
public T borrow(long timeout, final TimeUnit timeUnit) throws InterruptedException {
   // 1. thử connection thread này vừa dùng (threadLocalList), CAS NOT_IN_USE -> IN_USE
   // 2. quét sharedList, CAS từng cái
   final var waiting = waiters.incrementAndGet();
   try {
      listener.addBagItem(waiting);                          // 3. xin tạo thêm (nếu chưa tới max)
      timeout = timeUnit.toNanos(timeout);
      do {                                                   // 4. chờ người khác trả
         final var start = currentTime();
         final T bagEntry = handoffQueue.poll(timeout, NANOSECONDS);
         if (bagEntry == null || bagEntry.compareAndSet(STATE_NOT_IN_USE, STATE_IN_USE)) return bagEntry;
         timeout -= elapsedNanos(start);
      } while (timeout > 10_000);
      return null;                                           // hết giờ -> pool ném exception
   } finally {
      waiters.decrementAndGet();
   }
}
```

(Rút gọn bước 1–2.) Tạo connection mới chạy trên một executor riêng, không phải trên thread đang chờ, nên một DB chậm kết nối không làm `connectionTimeout` bị vượt.

Chú ý kiểm tra sống: nếu connection đã "chết lặng" sau NAT, `isValid()` có thể chờ tới `validationTimeout` (mặc định 5 giây) mới kết luận. Đó là lý do nên để `maxLifetime` thay connection trước khi thiết bị giữa đường quên nó.

PostgreSQL qua mạng có TLS còn chênh hơn mức 25 lần ở mục 1 (chưa đo). Thí nghiệm pool cạn chạy năm lần cho 512–522 ms. Handoff công bằng: ai chờ trước nhận trước; connection chết khi kiểm tra thì bị đóng, thread lấy cái khác trong thời gian còn lại.
::::

## 3. Các tham số quan trọng

**Ý chính:** chờ bao lâu, connection sống bao lâu, ai giữ quá lâu.

| Tham số (`spring.datasource.hikari.*`) | Mặc định 7.0.2 | Đặt thế nào |
| --- | --- | --- |
| `maximumPoolSize` | 10 | Theo mục 4 |
| `minimumIdle` | = max | Giữ nguyên: pool cố định |
| `connectionTimeout` | 30 s | 1–3 s, ngắn hơn timeout request |
| `idleTimeout` | 10 phút | Chỉ dùng khi `minimumIdle` < max |
| `maxLifetime` | 30 phút | < mọi timeout của DB và mạng |
| `keepaliveTime` | 2 phút | Chạm connection rảnh để khỏi bị đóng |
| `leakDetectionThreshold` | 0 = tắt | Log nơi mượn quá ngưỡng |
| `validationTimeout` | 5 s | Hạn kiểm tra còn sống |

:::pitfall[maxLifetime dài hơn timeout của database hoặc mạng]{level=senior}
Thiết bị giữa đường xoá connection trước thì pool đưa ra connection chết: `Connection reset` hoặc treo.

Đặt ngắn hơn vài giây so với MySQL `wait_timeout`, PgBouncer `server_idle_timeout`, firewall, NAT Gateway/NLB của AWS (350 s rảnh); thêm `keepaliveTime` ~60 s.
:::

::::deep[Đọc thêm: giá trị tối thiểu và giới hạn của hạ tầng]
- Tối thiểu: `connectionTimeout` 250 ms, `maxLifetime` 30 s, `keepaliveTime` 30 s (và phải nhỏ hơn `maxLifetime`), `leakDetectionThreshold` 2 s.
- `minimumIdle` bằng `maximumPoolSize` nghĩa là không phải tạo connection lúc tải vọt lên.
- `maxLifetime` trừ ngẫu nhiên tới 25% để các connection không cùng hết tuổi một lúc.
- MySQL `wait_timeout` mặc định 8 giờ, nhiều nơi hạ xuống vài phút.
- `keepaliveTime` giữ connection rảnh khỏi bị coi là rảnh; `maxLifetime` thay hẳn connection trước giới hạn tuổi thọ.
::::

::::deep[Leak detection: log thật khi giữ connection quá ngưỡng]
:::til[Leak detection chỉ báo, không thu hồi connection]{level=mid}
Với `leakDetectionThreshold=2000`, mượn một connection rồi giữ 2,5 giây, HikariCP log:

`WARN ProxyLeakTask - Connection leak detection triggered for conn262: url=jdbc:h2:mem:lab user=SA on thread main, stack trace follows`

kèm stack trace chỗ gọi `getConnection()`. Connection không bị thu hồi; trả muộn thì HikariCP log INFO `unleaked`. Đặt ngưỡng lớn hơn transaction dài nhất hợp lệ (ví dụ 30–60 giây). Leak giữ transaction mở hàng giờ ra sao có ở [Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim).
:::
::::

## 4. Chọn kích thước pool

**Ý chính:** pool chỉ cần đủ cho số connection **đang bận**; to hơn chỉ dời hàng đợi vào DB.

| Con số | Cách tính | Ví dụ |
| --- | --- | --- |
| Điểm khởi đầu | `(core của DB × 2) + số đĩa`, **tổng** mọi instance | DB 8 core, SSD: ~17 |
| Little's Law | throughput × thời gian giữ ([ước lượng](/posts/uoc-luong-back-of-the-envelope)) | 2.000 tx/s × 5 ms = 10 bận |
| Giới hạn DB | instance × pool + job + admin < `max_connections` | 20 pod × 10 = 200 > 100 |

:::tradeoff[Pool to hay pool nhỏ]{level=senior}
DB bão hoà thì thêm connection chỉ tăng tranh chấp: mọi query cùng chậm. Pool nhỏ giữ hàng đợi ở app, nơi `connectionTimeout` cắt được và `pending` thấy được.

Chỉ tăng khi `pending` cao **và** DB còn dư CPU. Quá nhiều instance: PgBouncer.
:::

::::deep[Đọc thêm: nguồn công thức]
- Công thức lấy từ wiki "About Pool Sizing" của HikariCP, gốc từ PostgreSQL; "số đĩa" là số đĩa hiệu dụng.
- Thí nghiệm khớp Little's Law: pool 10, giữ ~55 ms. Số việc trong hệ thống = tốc độ đến × thời gian ở lại. 10 / 0,055 s ≈ 180 task/s nên 200 task cần ~1,1 s; đo được 1.112–1.167 ms.
- Giới hạn DB tính cả migration. Pool to chỉ giảm chờ ở app khi DB còn rảnh; tranh chấp khi bão hoà là CPU, lock, bộ nhớ.
::::

## 5. PgBouncer transaction pooling và các bẫy

**Ý chính:** chế độ **transaction** cho nghìn connection phía app dùng chung vài chục connection thật, nhưng mọi thứ gắn **session** không còn tin được.

| Chế độ | Connection thật thuộc về client trong | Dùng khi |
| --- | --- | --- |
| `session` | Cả phiên | Cần đủ tính năng session |
| `transaction` | Một transaction | Nhiều instance, transaction ngắn: phổ biến nhất |
| `statement` | Một câu lệnh | Hiếm |

Hỏng ở transaction mode: `SET` cấp session (dùng `SET LOCAL`), advisory lock, `LISTEN/NOTIFY`, bảng tạm, cursor `WITH HOLD`, prepared statement.

:::pitfall[Prepared statement qua PgBouncer transaction mode]{level=senior}
Sau `prepareThreshold` (mặc định 5) lần, pgjdbc dùng named statement; sang connection khác lỗi `prepared statement "S_1" does not exist`.

Chữa: PgBouncer 1.21+ với `max_prepared_statements` > 0, hoặc `prepareThreshold=0` trong JDBC URL.
:::

::::deep[Đọc thêm: HikariCP đứng trước PgBouncer]
- Transaction sau có thể chạy trên connection khác: đó là gốc của mọi lỗi trên. `SET` hay dùng: `search_path`, `timezone`, `statement_timeout`. Advisory lock, bảng tạm, cursor chỉ hỏng khi sống qua nhiều transaction. Chế độ `statement` cấm transaction nhiều câu.
- PgBouncer 1.21+ theo dõi prepared statement ở tầng protocol; tài liệu hiện tại ghi `max_prepared_statements` mặc định 200. `PREPARE`/`EXECUTE` viết bằng SQL thì vẫn hỏng.
- Ứng dụng vẫn giữ HikariCP trước PgBouncer; khi đó `maxLifetime` và keepalive phải hợp với `client_idle_timeout` của PgBouncer.
::::

## 6. `@Transactional` giữ connection khi gọi ra ngoài

**Ý chính:** Spring giữ connection từ đầu transaction tới commit; gọi HTTP bên trong cũng tính vào thời gian giữ.

```java
@Transactional
public void pay(long orderId) {
    Order o = orders.findById(orderId).orElseThrow();
    PaymentResult r = gateway.charge(o);     // HTTP 50 ms–30 s, connection vẫn bị giữ
    o.markPaid(r.reference());
}
```

200 virtual thread, pool 10, mỗi task `SELECT 1` + gọi ngoài 50 ms:

| Gọi ngoài ở đâu | `connectionTimeout` | OK / lỗi | Tổng | Chờ tối đa |
| --- | --- | --- | --- | --- |
| Trong lúc giữ | 30 s | 200 / 0 | 1.112–1.167 ms | 192 |
| Trong lúc giữ | 500 ms | 98 / 102 | 524–557 ms | 192–193 |
| Trước khi mượn | 30 s | 200 / 0 | 54–62 ms | 0–1 |
| Trước khi mượn | 500 ms | 200 / 0 | 55–63 ms | 0–2 |

Gọi ngoài trước, rồi mở transaction ngắn để ghi (`TransactionTemplate` hoặc tách bean): nhanh hơn ~20 lần, hết lỗi.

:::pitfall[open-in-view giữ connection tới hết request]{level=mid}
Spring Boot mặc định `spring.jpa.open-in-view=true`: connection có thể bị giữ tới khi viết xong response. Với API, đặt `false`, tải đủ dữ liệu trong service (fetch join, DTO projection).
:::

::::deep[Đọc thêm: hai bước nhất quán và open-in-view]
- Số đo trong bảng là khoảng của 5 lần chạy; "Chờ tối đa" là số thread chờ connection nhiều nhất.
- Tách bean để proxy `@Transactional` có tác dụng (gọi nội bộ không qua proxy).
- Cần hai bước nhất quán thì dùng trạng thái trung gian, idempotency key hoặc outbox: [distributed transaction, saga và outbox](/posts/distributed-transaction-saga-2pc-outbox).
- Open-in-view giữ EntityManager mở suốt request để lazy loading chạy được trong controller; Spring Boot log cảnh báo lúc khởi động. Sau lần truy cập DB đầu, connection bị giữ cả trong các lời gọi HTTP sau đó.
::::

## 7. Virtual thread và pool

**Ý chính:** thread gần như miễn phí, nên số connection thành chốt chặn (back-pressure) chính.

- Đừng tăng `maximumPoolSize` theo số virtual thread; vẫn tính theo Little's Law.
- `connectionTimeout` ngắn biến quá tải thành lỗi nhanh (bảng trên: 102 lỗi sau ~500 ms).
- JDK 21–23: chờ I/O trong `synchronized` ghim carrier thread; JDK 24 (JEP 491) đã sửa.

::::deep[Đọc thêm: pinning và bài liên quan]
- Giới hạn cũ là 200 thread Tomcat; với virtual thread, `connectionTimeout` quyết định quá tải thành chờ hay thành lỗi.
- Driver cũ dùng `synchronized` quanh I/O có thể làm cạn carrier thread trên JDK 21–23.
- Thread pool, virtual thread, `Semaphore`: [ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread). Tầng epoll: [I/O model và epoll](/posts/io-model-epoll-va-file-descriptor).
::::

## 8. Pool của HTTP client và thread pool

**Ý chính:** HTTP client cũng có pool, và giới hạn **theo host** thường nhỏ hơn bạn nghĩ.

| Client | Mặc định |
| --- | --- |
| Apache HttpClient 5.5.1 | Tổng 25, **mỗi route 5** |
| OkHttp 4.12.0 | Giữ 5 connection rảnh, 5 phút |
| JDK `HttpClient` (21) | HTTP/1.1 không giới hạn; HTTP/2 một connection mỗi host |

Tomcat 200 thread, Hikari 10: DB chậm thì 190 thread đứng chờ; ổn nếu `connectionTimeout` ngắn.

::::deep[Đọc thêm: chi tiết từng client, dùng chung client]
- Apache (`PoolingHttpClientConnectionManager`): request thứ 6 tới cùng host chờ lease; đặt `connectionRequestTimeout`.
- OkHttp (`ConnectionPool`): số request đồng thời giới hạn bởi `Dispatcher`.
- JDK `HttpClient`: connection rảnh giữ 30 giây; HTTP/2 ghép mọi request lên một connection.
- `connectionTimeout` 30 s với 190 thread chờ là nguy hiểm.

Tạo HTTP client một lần rồi dùng chung ([web và HTTP](/posts/web-va-rest-api)); timeout và bulkhead ở [Timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
::::

## 9. Metric cần theo dõi

**Ý chính:** có ai chờ không, giữ bao lâu, có timeout không; HikariCP đẩy sẵn qua Micrometer.

| `hikaricp.connections.*` | Đo gì | Cảnh báo khi |
| --- | --- | --- |
| `pending` | Thread đang chờ | > 0 kéo dài vài phút |
| `active` / `idle` / `max` | Đang mượn, rảnh, tối đa | `active` sát `max` |
| `acquire` | Thời gian chờ mượn | p99 tăng: pool hoặc DB nghẽn |
| `usage` | Thời gian giữ | p99 tăng: transaction dài, gọi ngoài |
| `timeout` | Lần mượn thất bại | > 0 |
| `creation` | Thời gian tạo | Tạo quá thường: `maxLifetime` ngắn hoặc DB cắt |

`usage` p99 tăng báo pool sắp cạn trước cả `pending`.

::::deep[Đọc thêm: usage và chữ ký pool cạn]
- Prometheus đổi dấu chấm thành gạch dưới (`hikaricp_connections_pending`).
- `usage` hay bị bỏ qua nhất, dù theo Little's Law nó cùng throughput quyết định số connection bận.
- Pool cạn thật có "chữ ký" `active = max` kèm `pending` > 0, một trong tám mẫu sự cố ở [bài xử lý sự cố và postmortem](/posts/xu-ly-su-co-va-postmortem).
::::

## Bài tập

### Bài 1: Tái hiện pool cạn và connectionTimeout

Dùng HikariCP + H2 trên JDK 21: (a) pool 2, giữ cả hai rồi mượn cái thứ ba với `connectionTimeout=500`, đọc lỗi; (b) pool 10, 200 virtual thread, so gọi ngoài 50 ms "trong lúc giữ" với "trước khi mượn".

::::deep[Lời giải bài 1: code và kết quả]
Classpath: `HikariCP-7.0.2.jar`, `h2-2.3.232.jar`, `slf4j-api-1.7.36.jar`, `slf4j-simple-1.7.36.jar`. Biên dịch bằng `javac -cp $CP PoolLab.java`, chạy `java -cp $CP:. PoolLab`.

```java
import com.zaxxer.hikari.*;
import java.sql.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

public class PoolLab {
    static HikariDataSource pool(String name, int size, long timeoutMs) {
        HikariConfig c = new HikariConfig();
        c.setPoolName(name);
        c.setJdbcUrl("jdbc:h2:mem:lab;DB_CLOSE_DELAY=-1");
        c.setUsername("sa");
        c.setMaximumPoolSize(size);
        c.setConnectionTimeout(timeoutMs);
        return new HikariDataSource(c);
    }

    public static void main(String[] args) throws Exception {
        // (a) lược bớt: pool("E1", 2, 500), hai thread giữ connection 3 s, thread chính gọi getConnection()
        //     rồi in tên exception, thời gian chờ và e.getMessage()
        // (b) giữ connection trong lúc gọi ngoài hay không
        for (boolean hold : new boolean[]{true, false}) for (long timeout : new long[]{30_000, 500}) {
            try (HikariDataSource ds = pool("E2", 10, timeout)) {
                ds.getConnection().close(); Thread.sleep(300);           // khởi động, cho pool đầy 10
                AtomicInteger ok = new AtomicInteger(), failed = new AtomicInteger(), maxPending = new AtomicInteger();
                HikariPoolMXBean mx = ds.getHikariPoolMXBean();
                ScheduledExecutorService sampler = Executors.newSingleThreadScheduledExecutor();
                sampler.scheduleAtFixedRate(() -> maxPending.accumulateAndGet(mx.getThreadsAwaitingConnection(), Math::max), 0, 5, TimeUnit.MILLISECONDS);
                long t = System.nanoTime();
                try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
                    for (int i = 0; i < 200; i++) ex.submit(() -> {
                        try {
                            if (!hold) Thread.sleep(50);                   // gọi ngoài trước khi mượn
                            try (Connection c = ds.getConnection(); Statement st = c.createStatement()) {
                                st.executeQuery("SELECT 1").close();
                                if (hold) Thread.sleep(50);                // gọi ngoài khi đang giữ
                            }
                            ok.incrementAndGet();
                        } catch (SQLException e) { failed.incrementAndGet(); }
                          catch (InterruptedException e) { Thread.currentThread().interrupt(); }
                    });
                }
                sampler.shutdownNow();
                System.out.printf("hold=%-5s timeout=%5d: ok=%3d failed=%3d wall=%4.0f ms maxPending=%d%n",
                        hold, timeout, ok.get(), failed.get(), (System.nanoTime() - t) / 1e6, maxPending.get());
            }
        }
    }
}
```

Một lần chạy (các lần khác nằm trong khoảng đã ghi ở mục 2 và 6):

```text
SQLTransientConnectionException after 512 ms
E1 - Connection is not available, request timed out after 505ms (total=2, active=2, idle=0, waiting=0)
hold=true  timeout=30000: ok=200 failed=  0 wall=1112 ms maxPending=192
hold=true  timeout=  500: ok= 98 failed=102 wall= 524 ms maxPending=192
hold=false timeout=30000: ok=200 failed=  0 wall=  54 ms maxPending=0
hold=false timeout=  500: ok=200 failed=  0 wall=  55 ms maxPending=0
```

Đọc kết quả:

- (a) Lỗi đến sau khoảng `connectionTimeout` cộng vài ms; `waiting=0` vì thread vừa hết giờ đã rời hàng chờ.
- (b) Khi giữ connection, 10 connection phục vụ lần lượt khoảng 20 lượt × 55 ms ≈ 1,1 s, đúng Little's Law. Với timeout 500 ms, chỉ những task được phục vụ trong khoảng 9–10 lượt đầu thành công (98), còn lại lỗi. Khi gọi ngoài trước, 200 virtual thread ngủ song song 50 ms rồi mỗi task chỉ giữ connection vài chục micro giây, không ai phải chờ.

Chưa chạy: PostgreSQL thật qua mạng có TLS, PgBouncer (Docker không chạy trên máy này).
::::

### Bài 2: Chọn kích thước pool cho một hệ thống

6 instance, autoscale tối đa 12. PostgreSQL 8 core, SSD, `max_connections = 200`. Cao điểm 3.000 tx/s, giữ connection trung bình 8 ms, p99 30 ms. Batch cần 10 connection, chừa 10 cho admin, migration. Chọn `maximumPoolSize` và `connectionTimeout`.

::::deep[Lời giải bài 2]
1. **Little's Law, trung bình**: 3.000 × 0,008 = **24 connection bận** trên toàn hệ thống.
2. **Lúc chậm**: nếu nhiều transaction cùng chạm p99, 3.000 × 0,03 = 90. Đây là mức tối đa khi DB đã chậm; cấp đủ 90 connection chỉ làm DB chậm thêm.
3. **Công thức**: 8 × 2 + 1 = **17** connection làm việc hiệu quả cùng lúc. 24 đã vượt một chút: DB gần bão hoà lúc cao điểm, nên giảm thời gian giữ (8 ms khá dài cho OLTP) trước khi nghĩ tới pool to hơn.
4. **Chia cho instance**: lúc 12 instance (trường hợp xấu nhất về số connection), 24 / 12 = 2 bận mỗi instance; lúc 6 instance là 4. Chọn **`maximumPoolSize = 6`**: đủ cho 4 bận trung bình cộng biên độ khi 6 instance, và khi 12 instance là 72 connection.
5. **Kiểm tra giới hạn**: 12 × 6 + 10 (batch) + 10 (admin) = 92 < 200. Còn dư để deploy kiểu rolling (instance cũ và mới cùng sống) mà không chạm `max_connections`.
6. **`connectionTimeout`**: API cam kết p99 ≤ 1 giây thì đặt khoảng 500 ms–1 s: hết connection là lỗi nhanh, trả 503 để client retry, thay vì giữ thread 30 giây.
7. **Theo dõi**: `pending` và `usage` p99 khi tải thử. `pending` cao mà CPU DB còn rảnh thì tăng lên 8; CPU DB đã cao thì không tăng mà tối ưu query.

Nếu sau này cần 50 instance, 50 × 6 = 300 vượt giới hạn: đặt PgBouncer transaction mode trước PostgreSQL thay vì hạ pool xuống 2–3.
::::


## Ghi nhớ

- [ ] Connection đắt vì TCP, TLS, xác thực, fork; pool trả một lần.
- [ ] Pool cạn thường do giữ lâu: tìm ai giữ, giữ bao lâu.
- [ ] Kích thước: Little's Law, `(core × 2) + đĩa`, instance × pool < `max_connections`.
- [ ] `maxLifetime` < timeout của DB và mạng; `connectionTimeout` 1–3 s.
- [ ] Không gọi HTTP trong `@Transactional`; tắt open-in-view.
- [ ] PgBouncer transaction mode: không tin thứ gắn session.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| connection pool | /kəˈnek.ʃən puːl/ | bể connection dùng lại | "The pool pays the handshake cost once and lends connections out." |
| pool exhaustion | /puːl ɪɡˈzɑːs.tʃən/ | pool cạn | "Pool exhaustion showed up as connection timeouts, not as slow queries." |
| hold time | /hoʊld taɪm/ | thời gian giữ | "Hold time, not pool size, decided our throughput." |
| connection leak | /kəˈnek.ʃən liːk/ | rò connection | "Leak detection pointed at a code path that never closed the connection." |
| back-pressure | /bæk ˈpreʃ.ɚ/ | chặn bớt khi quá tải | "With virtual threads, the pool is the back-pressure point." |
| transaction pooling | /trænˈzæk.ʃən ˈpuː.lɪŋ/ | gộp theo transaction | "Transaction pooling breaks anything that relies on session state." |
| headroom | /ˈhed.ruːm/ | biên độ dự phòng | "We kept headroom under max_connections for rolling deploys." |
| saturated | /ˈsætʃ.ə.reɪ.t̬ɪd/ | bão hoà | "Once the database is saturated, more connections only add contention." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
