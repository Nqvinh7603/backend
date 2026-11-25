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

Vibe-code với agent cho ra sản phẩm chạy được, nhưng tới phỏng vấn lại không giải thích nổi code của mình. MiniWallet là dự án ví điện tử mà mọi bài thực hành "Tự tay làm" trên trang cùng xây lên. Đây là **kế hoạch**, chưa có code nên chưa có số đo.

:::summary
- Một dự án lớn dần theo lộ trình; mỗi bài lõi thêm một mảnh, làm trong 30–45 phút.
- Chọn ví điện tử vì chuyển tiền buộc phải dùng transaction, lock, idempotency, outbox, cache, messaging.
- Sáu phase: Java thuần → một service → tin cậy → tách service → gateway và auth → vận hành.
- Phase 6 tuỳ chọn: **mua trước trả sau** (BNPL, kiểu Fundiin): thêm hạn mức, lịch trả góp, job thu nợ.
- Bắt đầu bằng **một** service; phase 3 mới tách, để trả lời được "vì sao tách".
- Service nghiệp vụ dùng Spring MVC + virtual thread; WebFlux chỉ ở gateway và endpoint đẩy SSE.
- Bẫy số 1: để agent viết phần lõi rồi chỉ đọc lại; lõi tự gõ, agent viết khung và hỏi vặn.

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

**Ý chính:** dự án lớn dần buộc bạn sống chung với quyết định cũ, điều demo rời không có; riêng chuyển tiền đã kéo theo gần hết cơ chế backend quan trọng.

| Tình huống | Cơ chế |
| --- | --- |
| Hai lệnh cùng lúc không được mất tiền | [isolation và locking](/posts/transaction-isolation-locking), [optimistic và pessimistic](/posts/optimistic-va-pessimistic-locking) |
| Client gửi lại vì timeout | [idempotency](/posts/idempotency-trong-he-thong-phan-tan) |
| Ghi DB xong phải báo service khác | [saga, 2PC, outbox](/posts/distributed-transaction-saga-2pc-outbox) |
| Xem số dư nhanh mà không sai | [cache-aside](/posts/cache-aside-va-invalidation) |
| Ngân hàng gọi lại muộn hoặc hai lần | [IPN muộn và đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat) |

## 2. Kiến trúc đích

**Ý chính:** cuối phase 5 có React UI, một gateway, bốn service, PostgreSQL, Redis, Kafka; đây là đích, không phải điểm xuất phát.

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

| Service | Trách nhiệm | Học được gì |
| --- | --- | --- |
| `wallet-service` | Tài khoản, số dư, chuyển tiền | Transaction, lock, idempotency, outbox, cache |
| `payment-service` | Nạp tiền qua ngân hàng giả | IPN muộn và trùng, saga |
| `notification-service` | Nhận sự kiện, báo người dùng | Consumer chịu message trùng, SSE |
| `gateway` | Định tuyến, JWT, rate limit | Lọc request ở biên |
| `auth-service` | Đăng nhập, cấp JWT | [JWT](/posts/spring-security-rest-jwt-resource-server) |

Mọi service dùng Spring Boot 4 và Java 21; UI React (Vite) phần lớn để agent viết.

::::deep[Công nghệ từng service và ba bảng lõi của wallet-service]
| Service | Công nghệ |
| --- | --- |
| `wallet-service` | Spring MVC, JPA, Flyway, PostgreSQL, Redis; cả lịch sử giao dịch |
| `payment-service` | Spring MVC, Kafka; nạp tiền qua cổng ngân hàng giả |
| `notification-service` | Kafka consumer, SSE bằng WebFlux; đẩy dữ liệu về trình duyệt |
| `gateway` | Spring Cloud Gateway (WebFlux); cửa vào, định tuyến |
| `auth-service` | Spring Security |

- `account(id, owner, balance, version)`: cột `version` dành cho optimistic locking.
- `ledger_entry(id, account_id, amount, transfer_id, created_at)`: sổ cái. Mỗi lần tiền đổi là một dòng mới, không sửa dòng cũ.
- `transfer(id, from_account, to_account, amount, status, created_at)`: một lệnh chuyển tiền và trạng thái của nó.
::::

## 3. Sáu phase, và vì sao chỉ tách ở phase 3

**Ý chính:** mỗi phase một mục tiêu; phase 0–2 chỉ có **một** service, tách ở phase 3 để tự thấy cái gì khó lên.

| Phase | Mục tiêu | Xây gì | Bài luyện |
| --- | --- | --- | --- |
| 0 | Mô hình tiền đúng | `wallet-core`: `Money`, `Account`, `LedgerEntry`, `TransferService` trong bộ nhớ | [BigDecimal](/posts/wrapper-bigdecimal-va-string), [JUnit 5](/posts/unit-test-junit-5-va-mockito) |
| 1 | Một service chạy thật với DB | `wallet-service`: REST tài khoản, số dư, chuyển tiền, lịch sử | [Locking](/posts/transaction-isolation-locking), [Testcontainers](/posts/test-spring-boot-slice-va-testcontainers) |
| 2 | Tin cậy khi retry | `Idempotency-Key`, bảng outbox, cache Redis, rate limit | [Rate limiting](/posts/rate-limiting-thuat-toan-va-redis) |
| 3 | Tách service | `payment-service`, `notification-service`, Kafka, saga nạp tiền | [Ranh giới service](/posts/microservices-ranh-gioi-service) |
| 4 | Lớp biên | `gateway` (JWT, rate limit), `auth-service`, endpoint SSE | [Gateway](/posts/spring-cloud-config-discovery-gateway) |
| 5 | Vận hành | Docker Compose, CI, log, metric, tracing, load test k6 | [Docker](/posts/docker-cho-spring-boot), [CI/CD](/posts/ci-cd-pipeline-cho-backend), [tracing](/posts/distributed-tracing-opentelemetry), [load test](/posts/performance-test-load-stress-soak) |
| 6 (tuỳ chọn) | Mua trước trả sau | `bnpl-service`: hạn mức, lịch trả góp, job thu kỳ đến hạn, trả tiền cửa hàng | [Lập lịch job phân tán](/posts/lap-lich-job-phan-tan-quartz-cluster), [đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat) |

Phase 3: nạp tiền đi qua hai service nên mất transaction chung, message có thể trùng hoặc muộn. Lúc đó saga và outbox mới có lý do tồn tại.

:::tradeoff[Tách service ngay từ đầu hay bắt đầu bằng một service]{level=mid}
- **Một service trước**: ít thứ phải chạy, transaction lo nhất quán; đổi lại phải refactor khi tách.
- **Nhiều service từ đầu**: ranh giới chỉ là đoán, lỗi nào cũng lẫn lỗi mạng.
- MiniWallet chọn cách đầu: lần refactor ở phase 3 là chuyện để kể khi phỏng vấn.
:::

:::pitfall[Dựng đủ năm service ngay từ ngày đầu]{level=mid}
Nhiều tuần cấu hình Kafka, gateway mà chưa có một lệnh chuyển tiền đúng, và không trả lời được "vì sao tách".
:::

## 4. Phase 6 mở rộng: mua trước trả sau (BNPL)

**Ý chính:** ví chuyển tiền người dùng **đã có**; BNPL cho mua khi **chưa có tiền**: nền tảng trả trước cho cửa hàng rồi thu lại theo kỳ.

Phase tuỳ chọn, làm sau phase 5: dùng lại sổ cái, lock, idempotency, saga; thêm hạn mức, lịch trả góp, job thu nợ, trạng thái quá hạn. Ví dụ quen: Fundiin chia đơn 3 kỳ, người mua không trả lãi, cửa hàng trả phí (theo hiểu biết chung, chưa đối chiếu tài liệu Fundiin).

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
| Hạn mức | Update có điều kiện trên `credit_line` | [Locking](/posts/optimistic-va-pessimistic-locking) |
| Lịch trả góp | Kỳ cuối nhận phần dư khi chia lẻ | [BigDecimal](/posts/wrapper-bigdecimal-va-string) |
| Job thu kỳ | Hằng ngày; mỗi kỳ trừ ví một lần dù job chạy lại | [Lập lịch job phân tán](/posts/lap-lich-job-phan-tan-quartz-cluster), [idempotency](/posts/idempotency-trong-he-thong-phan-tan) |
| Quá hạn | State machine mỗi kỳ; phí trễ là dòng sổ cái riêng | [Sổ cái và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su) |
| Trả cửa hàng, hoàn đơn | Saga: hoàn kỳ đã thu, hủy kỳ còn lại, nhả hạn mức | [Saga, outbox](/posts/distributed-transaction-saga-2pc-outbox), [đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat) |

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

::::deep[Bảng BNPL, chia tiền lẻ và job thu nợ chạy lại]
**Bảng.** `credit_line(user_id, credit_limit, used, version)`, giữ hạn mức bằng `UPDATE ... SET used = used + :x WHERE credit_limit - used >= :x`. `installment(order_id, seq, due_date, amount, status)`.

**Chia tiền lẻ.** 1.000.000đ chia 3 là 333.333,33...; VND không có đơn vị lẻ. Lưu tiền bằng số nguyên đồng (`long`), hai kỳ đầu 333.333đ, kỳ cuối nhận phần dư 333.334đ. Viết test: tổng các kỳ luôn bằng giá đơn, với mọi giá và mọi số kỳ.

**Job thu kỳ đến hạn.** Mỗi lượt chạy lấy các kỳ `status = 'DUE' AND due_date <= hôm nay`. Với từng kỳ:

1. Gọi `wallet-service` trừ tiền với key cố định `installment-{id}`. Chạy lại thì ví thấy key cũ và trả kết quả cũ, không trừ lần hai.
2. `UPDATE installment SET status = 'PAID' WHERE id = ? AND status = 'DUE'`. Trả về 0 dòng nghĩa là lượt khác đã xử lý, bỏ qua.
3. Ví không đủ tiền thì kỳ giữ `DUE`, thử lại lượt sau; quá số ngày cho phép thì chuyển `OVERDUE` và ghi phí trễ.

Khoá job (Quartz cluster, ShedLock) chỉ giảm số lần chạy trùng. Chống trừ hai lần là việc của key và update có điều kiện, vì job vẫn có thể chết giữa chừng rồi chạy lại.
::::

:::pitfall[Coi BNPL thật như một tính năng thêm vào ví]{level=mid}
BNPL thật là cho vay: cần pháp nhân được phép, KYC, chấm điểm tín dụng, thu nợ. Pet project chỉ dùng tiền giả, hạn mức cố định, không nhận người dùng thật.
:::

## 5. WebFlux dùng ở đâu, và không dùng ở đâu

**Ý chính:** WebFlux chỉ ở `gateway` và endpoint SSE; service nghiệp vụ có transaction dùng Spring MVC + virtual thread.

| Chỗ | Chọn | Vì sao |
| --- | --- | --- |
| `gateway` | WebFlux | Spring Cloud Gateway chạy trên WebFlux; chỉ chuyển tiếp, chờ I/O |
| Đẩy SSE | WebFlux | Server giữ một kết nối HTTP mở rất lâu cho mỗi người dùng |
| `wallet-service`, `payment-service` | MVC | JPA, JDBC blocking; code tuần tự dễ debug, [virtual thread](/posts/executorservice-va-virtual-thread) lo chờ I/O |

:::pitfall[Dùng WebFlux cho service gọi JPA blocking]{level=senior}
Gọi JPA trong handler WebFlux chặn event loop (nhóm thread nhỏ phục vụ mọi request); vài truy vấn chậm đủ làm cả service đứng. Đẩy sang thread pool riêng thì mất gần hết lợi ích.
:::

::::deep[Đánh đổi chi tiết: MVC + virtual thread so với WebFlux]
:::tradeoff[Spring MVC + virtual thread hay WebFlux cho service nghiệp vụ]{level=senior}
- **MVC + virtual thread**: code tuần tự, dùng JPA và `@Transactional` như thường, stack trace đọc được. Đổi lại không có sẵn backpressure (cơ chế để bên nhận báo bên gửi chậm lại).
- **WebFlux**: ít thread, có backpressure, hợp streaming và kết nối giữ lâu. Đổi lại phải reactive từ đầu tới cuối (cả driver DB), code và debug khó hơn.
- Service chủ yếu là transaction trên DB quan hệ thì chọn MVC.
:::
::::

## 6. Luật làm việc với agent

**Ý chính:** thứ phải giải thích khi phỏng vấn thì tự gõ, phần khung giao agent; sau đó agent đóng vai người phỏng vấn.

| Tự viết bằng tay | Agent được viết |
| --- | --- |
| Logic domain (`Money`, `Account`, `TransferService`) | `pom.xml` |
| Ranh giới transaction: mở ở đâu, khoá gì | Docker Compose |
| Câu SQL | Giao diện React |
| Test chứng minh một race | Dữ liệu test |

| Bước | Làm gì |
| --- | --- |
| 1. Tự viết | Phần lõi, không dán code từ agent |
| 2. Chạy | Nhìn test, log, kết quả SQL thật |
| 3. Cố tình phá | Bỏ lock, bỏ index, xem sai thế nào |
| 4. Nói to 2 phút | Như đang trả lời phỏng vấn |
| 5. Agent hỏi vặn | Dán ba câu hỏi cuối bài vào prompt dưới |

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
Thấy "hiểu rồi" khi đọc code agent là cảm giác dễ lừa nhất: nhận ra lời giải nhưng không dựng lại được khi đề đổi chút. Phép thử: đóng file, viết lại `TransferService` trên giấy.
:::

## 7. Bài thực hành trên trang hoạt động thế nào

**Ý chính:** mỗi bài lõi có phiếu "Tự tay làm" cuối trang tóm tắt, 30–45 phút, có ô đánh dấu từng bước.

Phiếu gồm: nhiệm vụ, phần tự viết / nhờ agent, 4–6 bước (không code lời giải), **kết quả phải thấy**, một cách **thử phá**, ba câu **agent hỏi lại bạn** cho prompt ở phần 6.

## 8. Chạy dự án ở đâu

**Ý chính:** laptop với Docker Compose; toàn hệ thống khoảng 6–8 GB RAM (**ước lượng**, chưa đo).

| Giai đoạn | Cần |
| --- | --- |
| Phase 0 | JDK 21 và Maven |
| Phase 1–2 | Thêm PostgreSQL, Redis |
| Phase 3 trở đi | Thêm Kafka và nhiều JVM, RAM tăng từ đây |
| VPS nhỏ | Chỉ bật phần đang học, như phase 1–2 |

## Ghi nhớ

- [ ] Giải thích được vì sao chuyển tiền kéo theo transaction, lock, idempotency, outbox, cache, messaging.
- [ ] Kể được sáu phase và vì sao chỉ tách service ở phase 3.
- [ ] Nói được WebFlux dùng ở đâu, không dùng ở đâu, và vì sao.
- [ ] Thuộc ranh giới tự viết / agent viết.
- [ ] Thuộc năm bước của vòng lặp mỗi bài.
- [ ] Nói được BNPL khác ví ở đâu, và job thu kỳ chống trừ hai lần thế nào.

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
