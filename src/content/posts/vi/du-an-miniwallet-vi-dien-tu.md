---
title: "MiniWallet: một pet project ví điện tử lớn dần theo lộ trình backend"
description: "Kế hoạch dự án MiniWallet mà các bài thực hành trên trang xoay quanh: vì sao chọn ví điện tử, kiến trúc đích, sáu phase từ Java thuần tới nhiều service, một phase mở rộng mua trước trả sau, WebFlux dùng ở đâu, và luật làm việc với agent để tự viết phần lõi."
date: 2026-11-20
area: system-design
level: mid
access: free
kind: practice
series: backend-advanced
tags: [pet-project, e-wallet, spring-boot, microservices, learning, ai-agent]
---

:::summary
```mermaid
flowchart LR
  P0["0. Java thuần"] --> P1["1. Một service + DB"] --> P2["2. Tin cậy khi retry"]
  P2 --> P3["3. Tách service"] --> P4["4. Gateway, auth"] --> P5["5. Vận hành"]
  P5 -.->|"tuỳ chọn"| P6["6. Mua trước trả sau"]
```

- MiniWallet là ví điện tử mà mọi bài "Tự tay làm" trên trang cùng xây; mỗi bài thêm một mảnh trong 30–45 phút.
- Chuyển tiền buộc phải dùng transaction, lock, idempotency, outbox, cache và messaging.
- Phase 0–2 chỉ có **một** service; phase 3 mới tách, để tự thấy cái gì khó lên.
- Service nghiệp vụ dùng Spring MVC + virtual thread; WebFlux chỉ ở gateway và endpoint SSE.
- Phần lõi tự gõ; agent viết khung, rồi đóng vai người phỏng vấn hỏi vặn.

**Đọc tiếp nếu:** bạn vibe-code ra sản phẩm chạy được nhưng không giải thích nổi code của mình khi phỏng vấn.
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

## 1. Vấn đề

Bạn có 20 demo rời, mỗi cái 200 dòng, không cái nào phải sống chung với quyết định cũ. Phỏng vấn hỏi "hai lệnh chuyển 500.000 đ cùng lúc thì sao" và bạn không có code thật để kể. Bài này là **kế hoạch**; code và số đo nằm ở từng bài thực hành.

## 2. Ý chính

Một dự án lớn dần buộc bạn sửa chính code mình viết tuần trước. Chuyển tiền đủ nhỏ để làm một mình, nhưng sai một đồng là thấy ngay.

| Phase | Mục tiêu | Xây gì |
| --- | --- | --- |
| 0 | Mô hình tiền đúng | `Money`, `Account`, `LedgerEntry`, `TransferService` trong bộ nhớ |
| 1 | Một service chạy với DB | `wallet-service`: REST tài khoản, số dư, chuyển tiền; Testcontainers |
| 2 | Tin cậy khi retry | `Idempotency-Key`, bảng outbox, cache Redis, rate limit |
| 3 | Tách service | `payment-service`, `notification-service`, Kafka, saga nạp tiền |
| 4 | Lớp biên | `gateway` (JWT, rate limit), `auth-service`, SSE |
| 5 | Vận hành | Docker Compose, CI, log, metric, tracing, load test k6 |
| 6 (tuỳ chọn) | Mua trước trả sau | `bnpl-service`: hạn mức, lịch trả góp, job thu kỳ đến hạn |

### 2.1 Vì sao chỉ tách ở phase 3?

Ở phase 3, nạp tiền đi qua hai service nên **mất transaction chung**, message có thể trùng hoặc muộn. Lúc đó saga và outbox mới có lý do tồn tại, và lần refactor là chuyện để kể khi phỏng vấn.

### 2.2 WebFlux ở đâu?

| Chỗ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| WebFlux | `gateway` chỉ chuyển tiếp; SSE giữ kết nối lâu | service gọi JPA, JDBC blocking |
| Spring MVC + virtual thread | `wallet-service`, `payment-service` có `@Transactional` | cần backpressure, streaming |
| Một service | phase 0–2, ranh giới còn đang đoán | đã có lý do tách cụ thể |

Gọi JPA trong handler WebFlux là **chặn event loop**: vài truy vấn chậm đủ làm cả service đứng.

## 3. Trong Java

Mảnh phase 6: chia 1.000.000 đ thành 3 kỳ. VND không có đơn vị lẻ, nên lưu tiền bằng số nguyên đồng (`long`).

```java
static long[] split(long total, int n) {
    long[] parts = new long[n];
    long base = total / n;                    // 333333
    for (int i = 0; i < n; i++) parts[i] = base;
    parts[n - 1] += total - base * n;         // kỳ cuối nhận phần dư
    return parts;
}

split(1_000_000, 3);   // [333333, 333333, 333334]
// test bất biến: tổng các kỳ == giá đơn, với mọi giá và mọi n
```

::::deep[Mua trước trả sau: job thu kỳ chạy lại không trừ hai lần]
BNPL cho mua khi **chưa có tiền**: nền tảng trả trước cho cửa hàng rồi thu lại theo kỳ. Hạn mức giữ bằng update có điều kiện: `UPDATE credit_line SET used = used + :x WHERE credit_limit - used >= :x`.

Job hằng ngày lấy các kỳ `status = 'DUE' AND due_date <= hôm nay`, với từng kỳ:

1. Gọi `wallet-service` trừ tiền với key cố định `installment-{id}`; chạy lại sau khi đã trừ thì ví trả kết quả cũ. Ví chỉ lưu key khi trừ **thành công**; lưu cả lỗi thiếu tiền thì những ngày sau vẫn nhận lại lỗi đó.
2. `UPDATE installment SET status = 'PAID' WHERE id = ? AND status = 'DUE'`; 0 dòng nghĩa là lượt khác đã xử lý.
3. Ví không đủ tiền thì giữ `DUE`; quá hạn thì chuyển `OVERDUE` và ghi phí trễ thành dòng sổ cái riêng.

Khoá job (Quartz cluster, ShedLock) chỉ giảm chạy trùng; chống trừ hai lần là việc của key và update có điều kiện. BNPL thật là cho vay, cần giấy phép và KYC; pet project chỉ dùng tiền giả.
::::

## 4. Làm việc với AI

**Giao cho AI:** `pom.xml`, Docker Compose, giao diện React, dữ liệu test. **Tự gõ:** logic domain, ranh giới transaction, câu SQL, test chứng minh một race.

**Tự kiểm sau mỗi bài:**

- [ ] Đóng file, viết lại `TransferService` trên giấy được.
- [ ] Đã chạy và nhìn test, log, kết quả SQL thật.
- [ ] Đã cố tình bỏ lock hoặc index và thấy nó sai thế nào.
- [ ] Nói to được 2 phút như đang trả lời phỏng vấn.

```text
Bạn là người phỏng vấn senior Java backend. Dưới đây là code TÔI tự viết
cho MiniWallet và ba câu hỏi của bài thực hành.
- Hỏi từng câu, chờ tôi trả lời rồi mới hỏi tiếp; hỏi vặn chỗ mơ hồ.
- KHÔNG viết lời giải, KHÔNG sửa code hộ tôi; chỉ ra dòng đáng ngờ.
- Cuối buổi: chấm từng câu 1–5 và nêu 2 điểm cần ôn lại.
```

## 5. Bài tập

### Bài 1: Chọn giữa hai kế hoạch

Agent đề xuất: (A) dựng đủ gateway, auth, wallet, payment, notification và Kafka trong tuần đầu; (B) một `wallet-service` với PostgreSQL, tách sau. Chọn, nêu lý do, nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 1]
Chọn **B**. Với A, bạn mất nhiều tuần cấu hình Kafka và gateway mà chưa có một lệnh chuyển tiền đúng; ranh giới service chỉ là đoán, và lỗi nào cũng lẫn lỗi mạng. B để transaction lo nhất quán, rồi tới phase 3 bạn tự thấy cái gì vỡ khi tách.

Lựa chọn đổi khi đã có lý do tách cụ thể: hai nhóm cần deploy độc lập, hay một phần cần scale khác hẳn phần còn lại.
::::

## Tóm tắt

- Một dự án lớn dần dạy nhiều hơn hai mươi demo rời.
- Chuyển tiền kéo theo transaction, lock, idempotency, outbox, cache, messaging.
- Một service trước; tách ở phase 3 khi đã có lý do.
- WebFlux cho gateway và SSE; MVC + virtual thread cho service có transaction.
- Lõi tự gõ, agent viết khung và hỏi vặn.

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
