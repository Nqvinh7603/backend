---
title: "MiniWallet: một pet project ví điện tử lớn dần theo lộ trình backend"
description: "Kế hoạch dự án MiniWallet mà các bài thực hành trên trang xoay quanh: vì sao chọn ví điện tử, kiến trúc đích, sáu phase từ Java thuần tới nhiều service, một phase mở rộng mua trước trả sau, WebFlux dùng ở đâu, và luật làm việc với agent để tự viết phần lõi."
date: 2026-11-20
area: system-design
level: mid
kind: practice
series: backend-advanced
tags: [pet-project, e-wallet, spring-boot, microservices, learning, ai-agent]
---

Vibe-code với agent cho ra sản phẩm chạy được, nhưng tới phỏng vấn lại không giải thích nổi code của mình. Bài này giới thiệu MiniWallet, dự án ví điện tử mà mọi bài thực hành "Tự tay làm" trên trang cùng xây lên. Đây là **kế hoạch**: chưa có dòng code nào, nên bài không có số đo.

:::summary
- Một dự án lớn dần theo lộ trình; mỗi bài lõi thêm một mảnh, làm trong 30–45 phút.
- Chọn ví điện tử vì chuyển tiền buộc phải dùng transaction, lock, idempotency, outbox, cache, messaging.
- Sáu phase: Java thuần → một service → tin cậy → tách service → gateway và auth → vận hành.
- Phase 6 tuỳ chọn: **mua trước trả sau** (BNPL, kiểu Fundiin). Dùng lại sổ cái, lock, idempotency; thêm hạn mức, lịch trả góp, job thu nợ.
- Bắt đầu bằng **một** service; phase 3 mới tách, để trả lời được "vì sao tách, cái gì khó lên".
- Service nghiệp vụ dùng Spring MVC + virtual thread; WebFlux chỉ ở gateway và endpoint đẩy SSE.
- Bẫy số 1: để agent viết phần lõi rồi chỉ đọc lại. Lõi tự gõ; agent viết khung và hỏi vặn.

**Hình dung:** xây một căn nhà rồi cơi nới dần, thay vì dựng hai mươi mô hình bìa.
:::

::::sheet
### Vì sao là ví điện tử
Chuyển tiền nhỏ nhưng **sai một đồng là thấy ngay**, nên kéo theo gần hết cơ chế backend hay bị hỏi.

- Trừ và cộng tiền: transaction, lock
- Gửi lại request: idempotency (làm lại không đổi kết quả)
- Báo cho service khác: outbox, Kafka
- Đọc số dư nhanh: cache Redis

### Kiến trúc đích
Giao diện React gọi qua **gateway**; phía sau là bốn service, báo tin cho nhau qua **Kafka**.

| Tầng | Thành phần | Việc |
| --- | --- | --- |
| Biên | `gateway`, `auth-service` | JWT, rate limit |
| Nghiệp vụ | `wallet`, `payment`, `notification` | Tiền, nạp tiền, thông báo |
| Hạ tầng | PostgreSQL, Redis, Kafka | Lưu, cache, sự kiện |

### Sáu phase
Mỗi phase thêm **một lớp khó**. Chỉ tách service ở phase 3, khi một service đã chạy đúng.

```mermaid
flowchart TD
  P0["0 · Java thuần: wallet-core"] --> P1["1 · Một service Spring Boot"]
  P1 --> P2["2 · Tin cậy: idempotency, outbox, cache"]
  P2 --> P3["3 · Tách: payment, notification, Kafka"]
  P3 --> P4["4 · Biên: gateway, auth, SSE"]
  P4 --> P5["5 · Vận hành: Compose, CI, k6"]
  P5 -.-> P6["6 · Mở rộng: mua trước trả sau"]
```

### Tự viết và nhờ agent
Thứ gì **phải giải thích được khi phỏng vấn** thì tự gõ; phần khung giao agent.

| Ai viết | Phần nào |
| --- | --- |
| Bạn | Domain, ranh giới transaction, SQL |
| Bạn | Test chứng minh race |
| Agent | `pom.xml`, Compose, UI, dữ liệu test |

### Vòng lặp mỗi bài
Mỗi bài thực hành đi đủ **năm bước**, khoảng 30–45 phút.

```mermaid
flowchart TD
  A["Tự viết"] --> B["Chạy"]
  B --> C["Cố tình phá"]
  C --> D["Nói to 2 phút"]
  D --> E["Agent hỏi vặn 3 câu"]
```

### Ghi nhớ
- Một dự án, sáu phase, mỗi bài một mảnh nhỏ.
- Một service trước; tách ở phase 3.
- WebFlux chỉ ở gateway và SSE.
- Phần lõi tự gõ, agent chỉ hỏi.
### Điểm phỏng vấn
- Vì sao không microservices từ đầu? → Chưa rõ ranh giới, chỉ thêm lỗi mạng.
- WebFlux dùng ở đâu? → Gateway và SSE; nghiệp vụ dùng MVC.
- Chuyển tiền gửi lại an toàn? → `Idempotency-Key` unique, lưu cùng transaction.
- Job thu kỳ trả góp chạy hai lần? → Key cố định theo kỳ, update có điều kiện `WHERE status = 'DUE'`.
### Lỗi thường gặp
- Để agent viết phần lõi rồi chỉ đọc lại.
- Dựng đủ năm service ngay ngày đầu.
- Dùng WebFlux cho service gọi JPA blocking.
::::

## 1. Vì sao một dự án, và vì sao là ví điện tử

**Ý chính:** một dự án lớn dần buộc bạn sống chung với quyết định cũ, thứ mà demo rời không có. Riêng chuyển tiền đã kéo theo gần hết cơ chế backend quan trọng:

- Hai lệnh cùng lúc không được làm mất tiền: [isolation và locking](/posts/transaction-isolation-locking), [optimistic và pessimistic](/posts/optimistic-va-pessimistic-locking).
- Client gửi lại vì timeout, không trừ hai lần: [idempotency](/posts/idempotency-trong-he-thong-phan-tan).
- Ghi DB xong phải báo service khác, không lạc sự kiện: [saga, 2PC, outbox](/posts/distributed-transaction-saga-2pc-outbox).
- Xem số dư nhanh mà không sai: [cache-aside](/posts/cache-aside-va-invalidation).
- Ngân hàng gọi lại muộn hoặc hai lần: [IPN muộn và đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat).

## 2. Kiến trúc đích

**Ý chính:** cuối phase 5 có giao diện React, một gateway, bốn service, cùng PostgreSQL, Redis và Kafka. Đây là đích đến, không phải điểm xuất phát.

```mermaid
flowchart LR
  UI["React UI (Vite)"] --> GW["gateway (WebFlux)"]
  GW --> AUTH["auth-service"]
  GW --> WAL["wallet-service"]
  GW --> PAY["payment-service"]
  GW -->|"SSE"| NOTI["notification-service"]
  BANK["Ngân hàng giả"] -->|"IPN muộn, trùng"| PAY
  WAL --> K{{"Kafka"}}
  PAY --> K
  K --> WAL
  K --> NOTI
  WAL --> PG[("PostgreSQL")]
  PAY --> PG
  AUTH --> PG
  WAL --> RD[("Redis")]
  GW --> RD
```

| Service | Trách nhiệm | Công nghệ | Học được gì |
| --- | --- | --- | --- |
| `wallet-service` | Tài khoản, số dư, chuyển tiền, lịch sử | Spring MVC, JPA, Flyway, PostgreSQL, Redis | Transaction, lock, idempotency, outbox, cache |
| `payment-service` | Nạp tiền qua cổng ngân hàng giả | Spring MVC, Kafka | IPN muộn và trùng, saga |
| `notification-service` | Nhận sự kiện, báo người dùng | Kafka consumer, SSE bằng WebFlux | Consumer chịu được message trùng, đẩy dữ liệu về trình duyệt |
| `gateway` | Cửa vào: định tuyến, JWT, rate limit | Spring Cloud Gateway (WebFlux) | Định tuyến, lọc request ở biên |
| `auth-service` | Đăng nhập, cấp JWT | Spring Security | [JWT](/posts/spring-security-rest-jwt-resource-server) |

Mọi service dùng Spring Boot 4 và Java 21. UI là React (Vite), phần lớn để agent viết.

::::deep[Ba bảng lõi của wallet-service]
- `account(id, owner, balance, version)`: cột `version` dành cho optimistic locking.
- `ledger_entry(id, account_id, amount, transfer_id, created_at)`: sổ cái. Mỗi lần tiền đổi là một dòng mới, không sửa dòng cũ.
- `transfer(id, from_account, to_account, amount, status, created_at)`: một lệnh chuyển tiền và trạng thái của nó.
::::

## 3. Sáu phase, và vì sao chỉ tách ở phase 3

**Ý chính:** mỗi phase có một mục tiêu và luyện một nhóm bài. Ba phase đầu chỉ có **một** service; tách ở phase 3 để tự thấy cái gì khó lên.

| Phase | Mục tiêu | Xây gì | Bài luyện |
| --- | --- | --- | --- |
| 0 | Mô hình tiền đúng | `wallet-core`: `Money`, `Account`, `LedgerEntry`, `TransferService` trong bộ nhớ | [BigDecimal](/posts/wrapper-bigdecimal-va-string), [JUnit 5](/posts/unit-test-junit-5-va-mockito) |
| 1 | Một service chạy thật với DB | `wallet-service`: REST tài khoản, số dư, chuyển tiền, lịch sử | [Locking](/posts/transaction-isolation-locking), [Testcontainers](/posts/test-spring-boot-slice-va-testcontainers) |
| 2 | Tin cậy khi retry | `Idempotency-Key`, bảng outbox, cache Redis, rate limit | [Rate limiting](/posts/rate-limiting-thuat-toan-va-redis) |
| 3 | Tách service | `payment-service`, `notification-service`, Kafka, saga nạp tiền | [Ranh giới service](/posts/microservices-ranh-gioi-service) |
| 4 | Lớp biên | `gateway` (JWT, rate limit), `auth-service`, endpoint SSE | [Gateway](/posts/spring-cloud-config-discovery-gateway) |
| 5 | Vận hành | Docker Compose, CI, log, metric, tracing, load test k6 | [Docker](/posts/docker-cho-spring-boot), [CI/CD](/posts/ci-cd-pipeline-cho-backend), [tracing](/posts/distributed-tracing-opentelemetry), [load test](/posts/performance-test-load-stress-soak) |
| 6 (tuỳ chọn) | Mua trước trả sau | `bnpl-service`: hạn mức, lịch trả góp, job thu kỳ đến hạn, trả tiền cửa hàng | [Lập lịch job phân tán](/posts/lap-lich-job-phan-tan-quartz-cluster), [đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat) |

Cái khó lên ở phase 3: nạp tiền đi qua hai service nên không còn transaction chung, message có thể trùng hoặc tới muộn. Lúc đó saga và outbox mới có lý do tồn tại.

:::tradeoff[Tách service ngay từ đầu hay bắt đầu bằng một service]{level=mid}
- **Một service trước**: ít thứ phải chạy, transaction lo tính nhất quán. Đổi lại phải refactor khi tách.
- **Nhiều service từ đầu**: giống kiến trúc đích ngay. Đổi lại ranh giới chỉ là đoán, lỗi nào cũng lẫn với lỗi mạng.
- MiniWallet chọn cách đầu: lần refactor ở phase 3 là chuyện để kể khi phỏng vấn.
:::

:::pitfall[Dựng đủ năm service ngay từ ngày đầu]{level=mid}
Kết quả là nhiều tuần cấu hình Kafka, gateway mà chưa có một lệnh chuyển tiền đúng. Bạn cũng không trả lời được "vì sao tách", vì chưa từng thấy nó khi còn gộp.
:::

## 4. Phase 6 mở rộng: mua trước trả sau (BNPL)

**Ý chính:** ví chỉ chuyển tiền người dùng **đã có**. BNPL cho người dùng mua khi **chưa có tiền**: nền tảng trả trước cho cửa hàng rồi thu lại theo kỳ. Phase này tuỳ chọn, làm sau phase 5. Nó dùng lại sổ cái, lock, idempotency, saga và thêm bốn mảnh mới: hạn mức, lịch trả góp, job thu nợ, trạng thái quá hạn.

Fundiin là ví dụ quen ở Việt Nam: chia đơn thành 3 kỳ, người mua không trả lãi, cửa hàng trả phí. Mô tả này theo hiểu biết chung, chưa đối chiếu với tài liệu của Fundiin.

```mermaid
sequenceDiagram
  participant U as Người mua
  participant M as Cửa hàng
  participant B as bnpl-service
  participant W as wallet-service
  U->>M: Trả 900.000đ bằng BNPL
  M->>B: Tạo đơn kèm Idempotency-Key
  B->>B: Giữ hạn mức, tạo 3 kỳ
  B->>W: Thu kỳ 1 từ ví người mua
  B->>W: Trả cửa hàng 900.000đ trừ phí
  Note over B,W: Job hằng ngày thu kỳ 2 và kỳ 3 khi đến hạn
```

| Mảnh mới | Cách làm | Dùng lại bài |
| --- | --- | --- |
| Hạn mức | `credit_line(user_id, credit_limit, used, version)`; giữ hạn mức bằng `UPDATE ... SET used = used + :x WHERE credit_limit - used >= :x` | [Locking](/posts/optimistic-va-pessimistic-locking) |
| Lịch trả góp | `installment(order_id, seq, due_date, amount, status)`; kỳ cuối nhận phần dư khi chia lẻ | [BigDecimal](/posts/wrapper-bigdecimal-va-string) |
| Job thu kỳ đến hạn | Chạy hằng ngày; mỗi kỳ chỉ trừ ví một lần dù job chạy lại | [Lập lịch job phân tán](/posts/lap-lich-job-phan-tan-quartz-cluster), [idempotency](/posts/idempotency-trong-he-thong-phan-tan) |
| Quá hạn | State machine cho từng kỳ; phí trễ là một dòng sổ cái riêng | [Sổ cái và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su) |
| Trả cửa hàng, hoàn đơn | Saga: hủy đơn thì hoàn kỳ đã thu, hủy kỳ còn lại, nhả hạn mức | [Saga, outbox](/posts/distributed-transaction-saga-2pc-outbox), [đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat) |

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED
  SCHEDULED --> DUE: tới ngày hạn
  DUE --> PAID: trừ ví thành công
  DUE --> OVERDUE: quá số ngày cho phép
  OVERDUE --> PAID: trả kèm phí trễ
  SCHEDULED --> CANCELLED: hủy đơn
  PAID --> [*]
  CANCELLED --> [*]
```

::::deep[Chia tiền lẻ và job thu nợ chạy lại]
**Chia tiền lẻ.** 1.000.000đ chia 3 là 333.333,33...; VND không có đơn vị lẻ. Lưu tiền bằng số nguyên đồng (`long`), hai kỳ đầu 333.333đ, kỳ cuối nhận phần dư 333.334đ. Viết test: tổng các kỳ luôn bằng giá đơn, với mọi giá và mọi số kỳ.

**Job thu kỳ đến hạn.** Mỗi lượt chạy lấy các kỳ `status = 'DUE' AND due_date <= hôm nay`. Với từng kỳ:

1. Gọi `wallet-service` trừ tiền với key cố định `installment-{id}`. Chạy lại thì ví thấy key cũ và trả kết quả cũ, không trừ lần hai.
2. `UPDATE installment SET status = 'PAID' WHERE id = ? AND status = 'DUE'`. Trả về 0 dòng nghĩa là lượt khác đã xử lý, bỏ qua.
3. Ví không đủ tiền thì kỳ giữ `DUE`, thử lại lượt sau; quá số ngày cho phép thì chuyển `OVERDUE` và ghi phí trễ.

Khoá job (Quartz cluster, ShedLock) chỉ giảm số lần chạy trùng. Chống trừ hai lần là việc của key và update có điều kiện, vì job vẫn có thể chết giữa chừng rồi chạy lại.
::::

:::pitfall[Coi BNPL thật như một tính năng thêm vào ví]{level=mid}
BNPL thật là cho vay: cần pháp nhân được phép, xác minh danh tính (KYC), chấm điểm tín dụng, thu nợ. Trong pet project chỉ dùng tiền giả và hạn mức cố định, không nhận người dùng thật.
:::

## 5. WebFlux dùng ở đâu, và không dùng ở đâu

**Ý chính:** WebFlux có ở `gateway` và endpoint đẩy SSE. Service nghiệp vụ có transaction dùng Spring MVC + virtual thread. Nói được lý do chính là câu trả lời phỏng vấn.

- **`gateway`**: Spring Cloud Gateway chạy trên WebFlux; nó chỉ chuyển tiếp và chờ I/O.
- **Đẩy SSE** (Server-Sent Events: server giữ một kết nối HTTP mở và đẩy sự kiện về trình duyệt): mỗi người dùng giữ một kết nối rất lâu.
- **`wallet-service`, `payment-service`**: JPA và JDBC là blocking. Spring MVC giữ code tuần tự, dễ debug; [virtual thread](/posts/executorservice-va-virtual-thread) lo phần nhiều request cùng chờ I/O.

:::pitfall[Dùng WebFlux cho service gọi JPA blocking]{level=senior}
Gọi JPA trong handler WebFlux là chặn event loop, nhóm thread nhỏ phục vụ mọi request; vài truy vấn chậm đủ làm cả service đứng. Đẩy sang thread pool riêng thì mất gần hết lợi ích.
:::

::::deep[Đánh đổi chi tiết: MVC + virtual thread so với WebFlux]
:::tradeoff[Spring MVC + virtual thread hay WebFlux cho service nghiệp vụ]{level=senior}
- **MVC + virtual thread**: code tuần tự, dùng JPA và `@Transactional` như thường, stack trace đọc được. Đổi lại không có sẵn backpressure (cơ chế để bên nhận báo bên gửi chậm lại).
- **WebFlux**: ít thread, có backpressure, hợp streaming và kết nối giữ lâu. Đổi lại phải reactive từ đầu tới cuối (cả driver DB), code và debug khó hơn.
- Service chủ yếu là transaction trên DB quan hệ thì chọn MVC.
:::
::::

## 6. Luật làm việc với agent

**Ý chính:** thứ gì phải giải thích được khi phỏng vấn thì tự gõ; phần khung thì giao agent. Sau đó agent đóng vai người phỏng vấn, không viết hộ.

| Tự viết bằng tay | Agent được viết |
| --- | --- |
| Logic domain (`Money`, `Account`, `TransferService`) | `pom.xml` |
| Ranh giới transaction: mở ở đâu, khoá gì | Docker Compose |
| Câu SQL | Giao diện React |
| Test chứng minh một race | Dữ liệu test |

Vòng lặp cho mỗi bài thực hành:

1. **Tự viết** phần lõi, không dán code từ agent.
2. **Chạy** và nhìn kết quả thật: test, log, kết quả SQL.
3. **Cố tình phá**: bỏ lock, bỏ index, xem nó sai thế nào.
4. **Giải thích thành lời trong 2 phút**, như đang trả lời phỏng vấn.
5. **Dán ba câu hỏi** cuối bài thực hành cho agent, để nó hỏi vặn.

Prompt dán sẵn cho bước 5:

```text
Bạn là người phỏng vấn senior Java backend. Dưới đây là code TÔI tự viết
cho dự án MiniWallet và ba câu hỏi của bài thực hành.
- Hỏi từng câu một, chờ tôi trả lời rồi mới hỏi tiếp.
- Hỏi vặn vào chỗ tôi trả lời mơ hồ: "vì sao", "nếu hai request cùng lúc
  thì sao", "nếu bỏ dòng này thì hỏng gì".
- KHÔNG viết lời giải, KHÔNG sửa code hộ tôi. Chỉ ra dòng đáng ngờ và
  hỏi; để tôi tự sửa.
- Cuối buổi: chấm từng câu trên thang 1–5 và nêu 2 điểm tôi cần ôn lại.

Code:
<dán code>

Ba câu hỏi:
<dán ba câu "Agent hỏi lại bạn">
```

:::pitfall[Để agent viết phần lõi rồi chỉ đọc lại]{level=mid}
Đọc code của agent thấy "hiểu rồi" là cảm giác dễ lừa nhất: bạn nhận ra lời giải đúng nhưng không tự dựng lại được khi đề đổi một chút. Phép thử: đóng file, viết lại `TransferService` trên giấy.
:::

## 7. Bài thực hành trên trang hoạt động thế nào

**Ý chính:** mỗi bài lõi có một phiếu "Tự tay làm" ở cuối trang tóm tắt một trang, các bước có ô đánh dấu. Mỗi phiếu tốn 30–45 phút.

Một phiếu có: nhiệm vụ, phần tự viết và phần nhờ agent, 4–6 bước (không đưa code lời giải), **kết quả phải thấy**, một cách **thử phá**, và ba câu **agent hỏi lại bạn** để dán vào prompt ở phần 6.

## 8. Chạy dự án ở đâu

**Ý chính:** chạy trên laptop bằng Docker Compose. Toàn hệ thống cần khoảng 6–8 GB RAM; đây là **ước lượng**, chưa đo. VPS nhỏ thì chạy ít service hơn.

- **Phase 0**: JDK 21 và Maven là đủ.
- **Phase 1–2**: thêm PostgreSQL, Redis.
- **Phase 3 trở đi**: thêm Kafka và nhiều JVM, RAM tăng từ đây.
- **VPS nhỏ**: chỉ bật phần đang học, như ở phase 1–2.

## Ghi nhớ

- Giải thích được vì sao chuyển tiền kéo theo transaction, lock, idempotency, outbox, cache, messaging.
- Kể được sáu phase và vì sao chỉ tách service ở phase 3.
- Nói được WebFlux dùng ở đâu, không dùng ở đâu, và vì sao.
- Thuộc ranh giới tự viết / agent viết và năm bước của vòng lặp.
- Nói được BNPL khác ví ở đâu, và job thu kỳ đến hạn chống trừ hai lần thế nào.

## Câu hỏi phỏng vấn

### Mid

:::interview[Vì sao bạn chọn ví điện tử làm pet project?]{level=mid}
**Vì chuyển tiền là nghiệp vụ nhỏ nhưng không cho phép sai, nên nó buộc mình dùng đúng transaction, lock, idempotency, outbox, cache và messaging.**

CRUD thông thường sai một chút vẫn "chạy được". Với tiền, hai lệnh cùng lúc hoặc một request gửi lại là lệch số dư ngay, và sổ cái (`ledger_entry`) cho mình cách kiểm tra: tổng các dòng phải khớp số dư.
:::

:::interview[Vì sao không làm microservices ngay từ đầu?]{level=mid}
**Vì lúc đầu chưa hiểu nghiệp vụ đủ để vạch ranh giới, và tách sớm chỉ đổi lời gọi hàm lấy lời gọi mạng có thể lỗi.**

Kế hoạch là ba phase đầu chỉ có `wallet-service`, chuyển tiền nằm trong một transaction. Phase 3 mới tách `payment-service` và `notification-service`. Khi đó thấy rõ cái giá: không còn transaction chung, phải dùng saga và outbox, message có thể trùng hoặc muộn. Cách vạch ranh giới có ở bài [ranh giới service](/posts/microservices-ranh-gioi-service).
:::

:::interview[Hai lệnh chuyển tiền cùng lúc từ một tài khoản, bạn chống mất tiền thế nào?]{level=mid}
**Khoá dòng tài khoản trong transaction: optimistic bằng cột `version`, hoặc pessimistic bằng `SELECT ... FOR UPDATE`, và luôn khoá hai tài khoản theo cùng một thứ tự.**

Không khoá thì hai transaction cùng đọc số dư cũ và ghi đè nhau (lost update). Optimistic hợp khi ít tranh chấp, lệnh thua thì thử lại. Pessimistic hợp khi tranh chấp nhiều. Khoá theo thứ tự id để A→B và B→A không deadlock. Chi tiết ở bài [optimistic và pessimistic locking](/posts/optimistic-va-pessimistic-locking).
:::

:::interview[Phần nào trong dự án do bạn tự viết, phần nào do AI viết?]{level=mid}
**Mình tự viết logic domain, ranh giới transaction, SQL và các test chứng minh race; agent viết `pom.xml`, Docker Compose, giao diện React và dữ liệu test.**

Ranh giới là: thứ gì mình phải giải thích được thì mình gõ. Sau mỗi phần, mình cố tình phá code để xem nó sai thế nào, rồi cho agent đóng vai người phỏng vấn hỏi lại, không cho nó viết lời giải.
:::

:::interview[Chia đơn 1.000.000đ thành 3 kỳ trả góp thế nào cho đúng?]{level=mid}
**Lưu tiền bằng số nguyên đồng, các kỳ đầu lấy phần nguyên của phép chia, kỳ cuối nhận phần dư, để tổng các kỳ luôn bằng giá đơn.**

Ra 333.333đ + 333.333đ + 333.334đ. Dùng `double` rồi làm tròn từng kỳ thì mất 1đ mỗi đơn, cộng dồn qua hàng triệu đơn thành lệch sổ. Đặt phần dư vào kỳ đầu hay kỳ cuối đều được; quan trọng là một quy tắc cố định và một test kiểm tra tổng.
:::

### Senior

:::interview[Bạn làm sao để một lệnh chuyển tiền gửi lại an toàn?]{level=senior}
**Client gửi header `Idempotency-Key`; server lưu key với ràng buộc unique trong cùng transaction với lệnh chuyển, và request trùng key nhận lại kết quả đã lưu.**

- Key do client sinh một lần cho mỗi ý định chuyển tiền, retry dùng lại key đó.
- Ràng buộc unique để database, không phải code, chặn hai request chạy song song.
- Lưu key và ghi sổ trong một transaction: không có trạng thái "đã trừ tiền nhưng chưa ghi key".
- Cùng key mà nội dung request khác thì trả lỗi.

Chi tiết ở bài [idempotency](/posts/idempotency-trong-he-thong-phan-tan). Với callback của ngân hàng thì dùng mã giao dịch của họ làm key, xem [IPN muộn và đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat).
:::

:::interview[Bạn dùng WebFlux ở đâu trong dự án, và vì sao không dùng ở mọi nơi?]{level=senior}
**Ở gateway và endpoint SSE, vì đó là nơi giữ nhiều kết nối chỉ chờ I/O. Service nghiệp vụ dùng Spring MVC + virtual thread vì JPA và JDBC là blocking.**

Gateway chỉ chuyển tiếp, SSE giữ kết nối lâu: non-blocking có lợi rõ. Service chuyển tiền thì trọng tâm là transaction; đưa WebFlux vào nghĩa là đổi cả tầng truy cập dữ liệu sang reactive, code khó đọc hơn mà nút thắt vẫn là database. Virtual thread đã giải quyết phần "nhiều request cùng chờ I/O" mà vẫn giữ code tuần tự.
:::

:::interview[Job thu kỳ trả góp đến hạn chạy hai lần. Bạn chống trừ tiền hai lần thế nào?]{level=senior}
**Mỗi kỳ có một idempotency key cố định (`installment-{id}`) gửi kèm lệnh trừ ví, và trạng thái kỳ chỉ đổi bằng update có điều kiện `WHERE status = 'DUE'`.**

- Key sinh từ id của kỳ, không sinh ngẫu nhiên, nên mọi lần chạy lại đều dùng cùng key.
- Ví lưu key với ràng buộc unique: lần trừ thứ hai nhận lại kết quả cũ.
- Hai lượt cùng cập nhật một kỳ: lượt thua cập nhật 0 dòng và bỏ qua.
- Khoá job bằng Quartz cluster hay ShedLock chỉ giảm chạy trùng, không thay được hai điều trên, vì job có thể chết giữa bước trừ ví và bước cập nhật.

Chi tiết ở bài [lập lịch job phân tán](/posts/lap-lich-job-phan-tan-quartz-cluster).
:::

## Từ vựng tiếng Anh

::::deep[Bảng từ vựng và câu mẫu]
| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| pet project | /pet ˈprɑː.dʒekt/ | dự án cá nhân để học | "My pet project is an e-wallet that I grew in phases." |
| ledger | /ˈledʒ.ɚ/ | sổ cái | "Every balance change is a new ledger entry." |
| idempotency key | /ˌaɪ.demˈpoʊ.tən.si kiː/ | khoá chống xử lý trùng | "The idempotency key makes a transfer safe to retry." |
| service boundary | /ˈsɝː.vɪs ˈbaʊn.dɚ.i/ | ranh giới service | "I split the services only after the boundaries were clear." |
| boilerplate | /ˈbɔɪ.lɚ.pleɪt/ | code khung, lặp lại | "I let the agent write boilerplate, not the domain logic." |
| race condition | /reɪs kənˈdɪʃ.ən/ | lỗi do tranh chấp thứ tự chạy | "I wrote a test that proves the race condition." |
| blocking call | /ˈblɑː.kɪŋ kɑːl/ | lời gọi chặn thread | "JDBC is a blocking call, so those services stay on Spring MVC." |
| trade-off | /ˈtreɪd.ɔːf/ | đánh đổi | "The trade-off of splitting was losing the single transaction." |
| installment | /ɪnˈstɑːl.mənt/ | kỳ trả góp | "The last installment takes the remainder." |
| credit limit | /ˈkred.ɪt ˈlɪm.ɪt/ | hạn mức tín dụng | "We hold the credit limit with a conditional update." |
| overdue | /ˌoʊ.vɚˈduː/ | quá hạn | "An overdue installment gets a late fee as a separate ledger entry." |
| settlement | /ˈset̬.əl.mənt/ | trả tiền, quyết toán cho cửa hàng | "Merchant settlement is reconciled every day." |
::::

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
