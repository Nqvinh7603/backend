---
title: "Connection pool và HikariCP: bên trong, cấu hình và chọn kích thước"
description: "Hai mươi pod đứng chờ connection trong khi CPU của PostgreSQL chỉ 15%. Lần ra ai đang giữ connection, tính pool cần bao nhiêu, đặt các timeout của HikariCP, và biết lúc nào cần PgBouncer."
date: 2026-11-18
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [connection-pool, hikaricp, pgbouncer, littles-law, virtual-threads]
---

:::summary
Pool cạn phần lớn là vì connection bị giữ lâu. Lấy số transaction mỗi giây nhân với thời gian mỗi cái giữ connection là ra số cần. Đừng gọi HTTP khi đang giữ connection, và tắt `open-in-view` thì bản sửa mới có tác dụng. Tổng pool của mọi pod phải nhỏ hơn `max_connections` của database.
:::

::::sheet
### Vì sao cần connection pool
Mỗi connection PostgreSQL mới phải bắt tay TCP, TLS, xác thực và tạo một process ở server. **Connection pool** mở sẵn một số connection để dùng lại.

| Cách làm (đo với H2, cùng máy) | Mỗi lần |
| --- | --- |
| Mở mới + `SELECT 1` + đóng | 1,09–1,18 ms |
| Mượn từ HikariCP + trả | 0,042–0,048 ms |

### getConnection chờ tối đa connectionTimeout
`getConnection` lấy một connection rảnh mà không cần khoá (CAS). Nếu hết, nó chờ tối đa bằng **`connectionTimeout`** (mặc định 30 giây).

```mermaid
flowchart TD
  A["getConnection"] --> B{"Có connection rảnh?"}
  B -->|có| R["Trả connection cho app"]
  B -->|không| C["Chờ trên SynchronousQueue"]
  C -->|có người trả| R
  C -->|hết connectionTimeout| X["SQLTransientConnectionException"]
```

### Tính kích thước pool bằng Little's Law
Pool chỉ cần đủ cho số connection bận cùng lúc. Pool lớn hơn không nhanh hơn, vì query lại chờ nhau trong database.

- Bắt đầu từ `(core của DB × 2) + số đĩa` cho tổng mọi pod
- **Little's Law**: 2.000 tx/giây × 5 ms = 10 connection bận
- Số pod × pool phải nhỏ hơn `max_connections` (mặc định 100)
- Có quá nhiều pod thì thêm PgBouncer

### Không gọi HTTP trong @Transactional
`@Transactional` giữ connection tới khi commit. Gọi HTTP bên trong làm 200 task mất khoảng 1.100 ms thay vì 55 ms.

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

### Tham số và metric HikariCP cần theo dõi
**`maxLifetime`** phải ngắn hơn mọi timeout của database, load balancer và NAT. `keepaliveTime` giữ cho connection rảnh không bị ngắt.

| Đặt / theo dõi | Gợi ý |
| --- | --- |
| `connectionTimeout` | 1–3 s, ngắn hơn timeout request |
| `minimumIdle` | Giữ bằng `maximumPoolSize` |
| `pending` | Cảnh báo khi trên 0 kéo dài |
| `usage` p99 | Tăng thì tìm chỗ giữ connection lâu |

### Ghi nhớ
- Pool cạn thường do connection bị giữ quá lâu.
- Dùng virtual thread thì số connection là giới hạn chính.
- PgBouncer transaction mode không giữ được `SET`, advisory lock, `LISTEN`.
- Đặt `spring.jpa.open-in-view=false` cho API.
### Điểm phỏng vấn
- Pool bao nhiêu connection là đủ? → Tính bằng Little's Law, bắt đầu nhỏ rồi đo `pending`.
- Pool lớn hơn có nhanh hơn không? → Không, database quá tải thì mọi query cùng chậm.
- Gặp lỗi `Connection is not available` thì làm gì? → Tìm đoạn code giữ connection lâu.
### Lỗi thường gặp
- Gọi HTTP trong `@Transactional` nên connection bị giữ suốt lời gọi.
- Tắt keepalive và để `maxLifetime` dài hơn timeout NAT nên pool đưa ra connection đã bị ngắt.
- Dùng prepared statement qua PgBouncer trước 1.21 nên gặp lỗi `S_1 does not exist`.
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

Service thanh toán vừa tăng lên 20 pod, mỗi pod mở sẵn 10 connection. PostgreSQL để `max_connections = 100`, nên những pod lên sau báo `FATAL: sorry, too many clients already` rồi chết. Team tạm giảm số pod để service chạy lại.

Tuần sau, cổng thanh toán của đối tác chậm đi 2 giây. Log đầy `SQLTransientConnectionException ... (total=10, active=10, waiting=180)`. Trong khi đó CPU của database chỉ 15%, tức là nó gần như không có việc.

## Gọi HTTP trong @Transactional làm cạn connection pool

Mở một connection tới PostgreSQL là bắt tay TCP, TLS, xác thực, rồi server sinh thêm một process. Đo bằng H2 trên cùng một máy, chưa có mấy bước nặng đó, mở mới đã mất khoảng 1,1 ms, còn mượn cái có sẵn chỉ 0,045 ms. Vì vậy app mở sẵn vài connection rồi cho các request dùng lại. Phần quản lý chúng gọi là connection pool, Spring Boot dùng HikariCP.

```mermaid
flowchart TD
  A["getConnection"] --> B{"Có connection rảnh?"}
  B -- có --> OK["Cho mượn"]
  B -- không --> E["Chờ tối đa connectionTimeout"]
  E -- "có người trả" --> OK
  E -- "hết giờ" --> X["SQLTransientConnectionException"]
```

Theo dòng log thì cả 10 cái đang được mượn, 180 request đứng chờ. Đoạn code giữ chúng là method đầu tiên dưới đây:

```java
// Sai: connection bị giữ suốt lời gọi HTTP 50 ms–30 s
@Transactional
public void pay(long orderId) {
    Order o = orders.findById(orderId).orElseThrow();
    PaymentResult r = gateway.charge(o);
    o.markPaid(r.reference());
}

// Đúng: gọi ngoài trước, transaction ngắn chỉ để ghi
public void pay(long orderId) {
    Order o = orders.findById(orderId).orElseThrow();     // không cần transaction
    PaymentResult r = gateway.charge(o);                  // không giữ connection
    tx.executeWithoutResult(s -> orders.markPaid(orderId, r.reference()));
}
// 200 virtual thread, pool 10, gọi ngoài 50 ms: 1.112 ms -> 55 ms, connectionTimeout 500 ms: 102 lỗi -> 0
```

`@Transactional` mượn connection từ lúc vào method và giữ tới lúc commit. Trong 2 giây chờ cổng thanh toán, connection đó không chạy câu SQL nào. Mười cái, mỗi cái kẹt 2 giây, thành ra một pod chỉ qua được khoảng 5 đơn mỗi giây.

Bản dưới gọi cổng thanh toán xong rồi mới mở một transaction ngắn để ghi. Trước khi gọi, vẫn nên ghi lại là đơn đang được thanh toán, để khách bấm lần nữa không bị trừ hai lần, xem [bài idempotency](https://steelreed.com/posts/idempotency-trong-he-thong-phan-tan/).

## spring.jpa.open-in-view giữ connection tới hết request

Sau khi sửa, test gọi thẳng service thì nhanh hẳn, nhưng gọi qua API vẫn chậm như cũ. Nguyên nhân là `spring.jpa.open-in-view`, Spring Boot mặc định bật. Nó giữ session JPA mở cho cả request, nên connection mượn từ câu `findById` đầu tiên nằm lại đó tới khi viết xong response, qua luôn 2 giây chờ kia. Với API thì đặt nó thành `false`.

## Tính kích thước connection pool bằng Little's Law

Service chạy 2.000 transaction mỗi giây, mỗi cái giữ connection 5 ms, thì cùng lúc có 2.000 × 0,005 = 10 connection đang bận. Phép nhân này tên là Little's Law. Để mỗi transaction giữ 50 ms thì con số thành 100. Rút ngắn thời gian giữ có lợi hơn nới pool là vì vậy.

Phía database cũng có giới hạn. Người ta hay bắt đầu từ số core nhân hai cộng số đĩa, tức khoảng 17 với máy 8 core. Quá mức đó thì các query giành nhau CPU và cùng chậm đi. Con số này tính cho cả cụm, nên 20 pod thì mỗi pod chỉ vài cái:

```yaml
spring:
  jpa:
    open-in-view: false
  datasource:
    hikari:
      maximum-pool-size: 4       # 20 pod × 4 = 80, dưới 100 còn chỗ cho job và người vào sửa tay
      connection-timeout: 2000   # 2 giây; để mặc định 30 giây thì khách bỏ đi trước khi thấy lỗi
      max-lifetime: 300000       # 5 phút, ngắn hơn mọi timeout của database và mạng
      keepalive-time: 60000      # mỗi phút chạm vào connection rảnh một lần
```

Sau đó nhìn hai metric. `hikaricp.connections.usage` cho biết mỗi lần mượn kéo dài bao lâu, cao thì tìm chỗ đang giữ lâu. `hikaricp.connections.pending` là số người đang chờ. Nó cứ trên 0 trong khi connection được trả nhanh và CPU database còn dư, lúc đó mới nới pool. Chuyển sang virtual thread cũng không đổi cách tính này: thread rẻ nên hàng nghìn request chạy cùng lúc, và pool là chỗ chúng phải xếp hàng.

## Dùng PgBouncer khi có quá nhiều pod

Tới 100 pod thì mỗi pod một connection cũng đã chạm giới hạn `max_connections`. Lúc đó đặt PgBouncer ở giữa, chạy chế độ transaction: rất nhiều client dùng chung một ít connection thật, mỗi cái chỉ thuộc về một client trong một transaction.

Đổi lại, thứ gì gắn với session đều không tin được nữa, như `SET`, advisory lock hay `LISTEN`. Lỗi hay gặp nhất là `prepared statement "S_1" does not exist`. PgBouncer từ 1.21 đã hỗ trợ prepared statement qua `max_prepared_statements`, bản mới bật sẵn. Nếu còn phải dùng bản cũ thì thêm `prepareThreshold=0` vào JDBC URL.

## Bài tập

### Bài 1: Duyệt đề xuất tăng maximumPoolSize lên 50

Dashboard: `pending` 180, `active = max = 10`, `usage` p99 là 2,1 giây, CPU database 15%. AI đề xuất `maximumPoolSize: 50` cho cả 20 pod. Database 8 core, SSD, `max_connections = 100`. Bạn trả lời sao?

::::deep[Lời giải Bài 1]
Không nhận. 20 × 50 = 1.000 connection, gấp 10 lần mức database cho phép, pod mới sẽ không khởi động nổi.

Số liệu cũng chỉ sang hướng khác. Database rảnh mà mỗi lần mượn kéo dài 2,1 giây, nghĩa là có đoạn code giữ connection trong lúc chờ việc khác. Tìm lời gọi ra ngoài nằm trong `@Transactional`, thường là cổng thanh toán, và đưa nó ra ngoài như ở trên.

Sửa xong thì tính lại pool. Database 8 core hợp với khoảng 17 connection bận cho cả cụm, nên mỗi pod 2 tới 5 là vừa. Cần nhiều pod hơn nữa thì đặt PgBouncer.
::::

### Bài 2: Sửa lỗi `Connection reset` khi đi qua NAT Gateway

Sáng nào cũng vậy, request đầu tiên sau một đêm vắng khách bị `Connection reset`, các request sau thì ổn. Service nằm sau NAT Gateway của AWS, Hikari đặt `keepaliveTime=0` (tắt) và `maxLifetime` để mặc định. Chuyện gì xảy ra, sửa thế nào?

::::deep[Lời giải Bài 2]
NAT Gateway bỏ những connection rảnh quá 350 giây và không báo cho bên nào. Keepalive đang tắt, `maxLifetime` là 30 phút, nên đêm vắng khách có connection nằm yên quá 350 giây. Pool tưởng nó còn sống và đưa cho request đầu tiên.

Đặt `keepaliveTime` khoảng 60 giây để connection rảnh luôn được chạm tới, và `maxLifetime` ngắn hơn mọi timeout trên đường đi, ví dụ 5 phút. Kiểm luôn `wait_timeout` nếu dùng MySQL, `server_idle_timeout` nếu có PgBouncer.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| connection pool | /kəˈnek.ʃən puːl/ | bể connection dùng lại | "The pool pays the handshake cost once and lends connections out." |
| pool exhaustion | /puːl ɪɡˈzɑːs.tʃən/ | pool cạn | "Pool exhaustion showed up as connection timeouts, not as slow queries." |
| hold time | /hoʊld taɪm/ | thời gian giữ | "Hold time, not pool size, decided our throughput." |
| connection leak | /kəˈnek.ʃən liːk/ | rò connection | "Leak detection pointed at a code path that never closed the connection." |
| back-pressure | /bæk ˈpreʃ.ɚ/ | chặn bớt khi quá tải | "With virtual threads, the pool is the back-pressure point." |
| transaction pooling | /trænˈzæk.ʃən ˈpuː.lɪŋ/ | dùng chung connection theo từng transaction | "Transaction pooling breaks anything that relies on session state." |
| headroom | /ˈhed.ruːm/ | biên độ dự phòng | "We kept headroom under max_connections for rolling deploys." |
| saturated | /ˈsætʃ.ə.reɪ.t̬ɪd/ | bão hoà | "Once the database is saturated, more connections only add contention." |
