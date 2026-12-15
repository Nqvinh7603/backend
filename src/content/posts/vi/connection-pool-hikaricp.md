---
title: "Connection pool và HikariCP: bên trong, cấu hình và chọn kích thước"
description: "Vì sao cần connection pool, HikariCP chờ connection thế nào, các tham số quan trọng, chọn kích thước bằng Little's Law, PgBouncer transaction pooling, @Transactional giữ connection, virtual thread, pool của HTTP client và metric cần theo dõi, kèm thí nghiệm đo bằng số."
date: 2026-11-18
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [connection-pool, hikaricp, pgbouncer, littles-law, virtual-threads]
---

:::summary
```mermaid
flowchart TD
  A["getConnection"] --> B{"Có connection rảnh?"}
  B -- có --> OK["Cho mượn"]
  B -- không --> E["Chờ tối đa connectionTimeout"]
  E -- "có người trả" --> OK
  E -- "hết giờ" --> X["SQLTransientConnectionException"]
```

- Mở connection PostgreSQL tốn TCP, TLS, xác thực và một **process** mới; pool trả giá đó một lần.
- Pool cạn: chờ tối đa `connectionTimeout` (mặc định 30 s) rồi ném `SQLTransientConnectionException`.
- Connection cần ≈ throughput × thời gian giữ (Little's Law): giữ ngắn quan trọng hơn pool to.
- Khởi đầu `(core của DB × 2) + số đĩa`; tổng mọi instance < `max_connections`; `maxLifetime` ngắn hơn mọi timeout của DB và mạng.
- Gọi HTTP trong `@Transactional` giữ connection suốt lời gọi: 200 task từ 55 ms thành 1.100 ms.

**Đọc tiếp nếu:** log có `Connection is not available, request timed out`, hoặc bạn sắp scale service lên nhiều pod dùng chung một database.
:::

::::sheet
### Vì sao cần connection pool
Mở connection PostgreSQL tốn TCP, TLS, xác thực và **fork một process** ở server. Pool trả giá đó một lần rồi **cho mượn lại**.

| Cách làm (H2, loopback) | Mỗi lần |
| --- | --- |
| Mở mới + `SELECT 1` + đóng | 1,09–1,18 ms |
| Mượn từ HikariCP + trả | 0,042–0,048 ms |

### getConnection chờ thế nào
Thử lấy connection rảnh theo kiểu lock-free (CAS); hết thì **xếp hàng chờ** người khác trả, tối đa **`connectionTimeout`** (mặc định 30 giây).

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

## 1. Vấn đề

Service thanh toán 20 pod, mỗi pod pool 10, PostgreSQL `max_connections = 100`. Sau khi scale, pod mới lỗi `too many connections`. Tuần sau cổng thanh toán chậm 2 giây, log đầy `SQLTransientConnectionException ... (total=10, active=10, waiting=180)`, trong khi CPU của DB chỉ 15%.

## 2. Ý chính

Tạo connection thì đắt (mở mới khoảng 1,1 ms trên loopback, mượn từ pool 0,045 ms, chưa tính TLS và fork), dùng thì rẻ. Pool chỉ cần đủ cho số connection **đang bận**: theo Little's Law, 2.000 transaction/s × 5 ms giữ = 10 connection. Pool to hơn chỉ dời hàng đợi vào DB, nơi mọi query cùng chậm.

| Tham số | Mặc định | Đặt thế nào |
| --- | --- | --- |
| `maximumPoolSize` | 10 | `(core DB × 2) + số đĩa`, chia cho số instance |
| `connectionTimeout` | 30 s | 1–3 s, ngắn hơn timeout request |
| `maxLifetime` | 30 phút | ngắn hơn MySQL `wait_timeout`, firewall, NAT (AWS NAT 350 s rảnh) |
| `keepaliveTime` | 2 phút (bản cũ: tắt) | ~60 s nếu có thiết bị mạng hay đóng connection rảnh |
| `leakDetectionThreshold` | tắt | bật khi nghi có chỗ giữ connection quá lâu |

### 2.1 Khi nào tăng pool, khi nào làm khác?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Tăng `maximumPoolSize` | `pending` cao **và** DB còn dư CPU | DB đã bão hoà, hoặc tổng vượt `max_connections` |
| Giữ connection ngắn hơn | `usage` p99 cao: transaction dài, gọi ngoài | |
| PgBouncer transaction mode | nhiều instance, transaction ngắn | cần `SET` cấp session, advisory lock, `LISTEN/NOTIFY` |
| `connectionTimeout` ngắn | muốn quá tải thành lỗi nhanh | job batch chấp nhận chờ lâu |

Với virtual thread, thread gần như miễn phí nên pool thành chốt chặn chính; đừng tăng pool theo số thread.

## 3. Trong Java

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

Cần ghi trạng thái "đang thanh toán" trước khi gọi để không trùng; xem bài idempotency. Đặt `spring.jpa.open-in-view=false` cho API, vì mặc định connection có thể bị giữ tới khi viết xong response. Ngôn ngữ khác: Go `database/sql` có `SetMaxOpenConns`; Node.js `pg.Pool` có `max`.

::::deep[PgBouncer, HTTP client và metric]
- **PgBouncer transaction mode**: connection thật thuộc về client trong một transaction. Hỏng: `SET` cấp session (dùng `SET LOCAL`), advisory lock, bảng tạm, prepared statement (pgjdbc chuyển sang named statement sau 5 lần chạy: lỗi `prepared statement "S_1" does not exist`). Chữa: PgBouncer 1.21+ với `max_prepared_statements`, hoặc `prepareThreshold=0`.
- **HTTP client cũng có pool**: Apache HttpClient 5 mặc định tổng 25, **mỗi route 5**. Gọi một host 50 request song song thì 45 cái chờ.
- **Metric** (`hikaricp.connections.*` qua Micrometer): `pending` > 0 kéo dài, `active` sát `max`, `acquire` p99 tăng (pool hoặc DB nghẽn), `usage` p99 tăng (giữ lâu).
::::

## 4. Làm việc với AI

**Giao cho AI:** tính kích thước pool từ throughput và thời gian giữ, tìm mọi lời gọi HTTP hay Kafka nằm trong `@Transactional`, viết dashboard từ metric Hikari.

**Tự kiểm trong code AI viết:**

- [ ] Số pod × `maximumPoolSize` + job + admin < `max_connections`.
- [ ] `connectionTimeout` vài giây, không để mặc định 30 s cho API.
- [ ] `maxLifetime` ngắn hơn mọi timeout của DB, proxy và mạng.
- [ ] Không có lời gọi HTTP, sleep hay chờ lock ngoài bên trong `@Transactional`.
- [ ] `open-in-view` tắt; có cảnh báo trên `pending` và `usage`.

## 5. Bài tập

### Bài 1: Duyệt đề xuất "tăng pool lên 50"

Dashboard: `pending` 180, `active = max = 10`, `usage` p99 2,1 s, CPU DB 15%. AI đề xuất `maximumPoolSize: 50` cho 20 pod. DB 8 core, SSD, `max_connections = 100`. Bạn trả lời gì?

::::deep[Lời giải Bài 1]
- 20 × 50 = 1.000 connection, gấp 10 lần `max_connections`: pod mới không khởi động được.
- CPU DB 15% và `usage` p99 2,1 s: connection bị **giữ lâu**, không phải DB chậm. Tìm chỗ gọi ngoài trong transaction (thường là cổng thanh toán).
- Sửa gốc như mục 3. Sau đó tính lại: DB 8 core gợi ý ~17 connection bận cho cả cụm; 20 pod thì mỗi pod 2–5, hoặc đặt PgBouncer giữa.
::::

### Bài 2: Đọc lỗi `Connection reset`

Mỗi sáng, request đầu tiên sau đêm ít traffic lỗi `Connection reset`, request sau thì ổn. Service chạy sau NAT Gateway của AWS, Hikari đặt `keepaliveTime=0` (tắt), `maxLifetime` mặc định. Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
- NAT Gateway xoá connection rảnh quá 350 s, không báo cho hai đầu. Keepalive tắt, `maxLifetime` 30 phút: connection rảnh nằm yên quá 350 s, nên pool đưa ra connection đã chết.
- Sửa: `keepaliveTime` ~60 s để chạm connection rảnh, `maxLifetime` ngắn hơn mọi timeout trên đường đi (ví dụ 5 phút). Kiểm cả MySQL `wait_timeout`, PgBouncer `server_idle_timeout`.
::::

## Tóm tắt

- Pool trả giá mở connection một lần; pool cạn thì chờ `connectionTimeout` rồi lỗi.
- Connection cần ≈ throughput × thời gian giữ: giữ ngắn quan trọng hơn pool to.
- Tổng mọi instance < `max_connections`; quá nhiều instance thì PgBouncer.
- `maxLifetime` ngắn hơn mọi timeout của DB và mạng.
- Không gọi HTTP trong `@Transactional`; tắt `open-in-view`.

Đọc thêm: [Transaction, isolation level và locking](/posts/transaction-isolation-locking).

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

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
