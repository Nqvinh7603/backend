---
title: "MiniWallet: một pet project ví điện tử lớn dần theo lộ trình backend"
description: "Một dự án ví điện tử lớn dần qua từng phase, thay cho hai mươi demo rời. Vì sao chọn đề tài này, mỗi phase xây gì, lúc nào mới tách service, và phần nào phải tự gõ để còn kể được khi phỏng vấn."
date: 2026-11-20
area: system-design
level: mid
access: free
kind: practice
series: backend-advanced
tags: [pet-project, e-wallet, spring-boot, microservices, learning, ai-agent]
---

:::summary
MiniWallet là một ví điện tử nhỏ mà các bài thực hành trên trang cùng xây, mỗi bài thêm một mảnh trong 30 tới 45 phút. Bắt đầu bằng Java thuần, rồi một service có database, tới phase 3 mới tách. Phần tiền nong bạn tự gõ, phần khung nhờ agent, xong thì để nó hỏi vặn lại bạn.
:::

::::sheet
### Vì sao chọn ví điện tử làm pet project
Chức năng chuyển tiền nhỏ nhưng cần gần hết cơ chế backend hay bị hỏi.

- Trừ và cộng tiền cần transaction, lock
- Gửi lại request cần **idempotency** để chỉ trừ một lần
- Báo cho service khác cần **outbox**, Kafka
- Đọc số dư nhanh cần cache Redis

### Kiến trúc microservices của MiniWallet
Giao diện React gọi qua gateway. Phía sau là bốn service, gửi sự kiện cho nhau qua Kafka.

| Tầng | Thành phần | Nhiệm vụ |
| --- | --- | --- |
| Cổng vào | `gateway`, `auth-service` | Kiểm JWT, rate limit |
| Nghiệp vụ | `wallet`, `payment`, `notification` | Chuyển tiền, nạp tiền, thông báo |
| Hạ tầng | PostgreSQL, Redis, Kafka | Dữ liệu, cache, sự kiện |

### Sáu phase từ Java thuần tới microservices
Mỗi phase thêm một nhóm kỹ thuật. Tới phase 3 mới tách service, khi service đầu đã chạy đúng.

```mermaid
flowchart TD
  P0["0 · Java thuần: wallet-core"] --> P1["1 · Một service Spring Boot"]
  P1 --> P2["2 · Tin cậy: idempotency, outbox, cache"]
  P2 --> P3["3 · Tách: payment, notification, Kafka"]
  P3 --> P4["4 · Biên: gateway, auth, SSE"]
  P4 --> P5["5 · Vận hành: Compose, CI, k6"]
  P5 -.-> P6["6 · Mở rộng: mua trước trả sau"]
```

### Phần tự viết và phần giao cho AI agent
Bạn tự viết phần phải giải thích khi phỏng vấn, agent viết code khung.

| Ai viết | Phần nào |
| --- | --- |
| Bạn | Domain, ranh giới transaction, SQL |
| Bạn | Test chứng minh race condition |
| Agent | `pom.xml`, Compose, UI, dữ liệu test |

### Năm bước làm một bài thực hành
Mỗi bài đi đủ năm bước trong 30 tới 45 phút.

```mermaid
flowchart TD
  A["Tự viết"] --> B["Chạy"]
  B --> C["Cố tình phá"]
  C --> D["Nói to 2 phút"]
  D --> E["Agent hỏi vặn 3 câu"]
```

### Ghi nhớ
- MiniWallet lớn dần, mỗi bài thêm một phần nhỏ.
- Làm một service trước, tới phase 3 mới tách.
- WebFlux chỉ dùng ở gateway và SSE.
- Tự viết phần xử lý tiền, agent chỉ hỏi.
### Điểm phỏng vấn
- Vì sao không microservices từ đầu? → Chưa rõ ranh giới, tách ra chỉ thêm lỗi mạng.
- WebFlux dùng ở đâu? → Ở gateway và SSE, service nghiệp vụ dùng MVC.
- Gửi lại lệnh chuyển tiền sao cho an toàn? → Lưu `Idempotency-Key` unique trong cùng transaction.
- Job thu kỳ trả góp chạy hai lần? → Key cố định theo kỳ và `WHERE status = 'DUE'` chặn trừ hai lần.
### Lỗi thường gặp
- Để agent viết phần xử lý tiền rồi chỉ đọc lại.
- Dựng đủ năm service ngay ngày đầu.
- Dùng WebFlux cho service gọi JPA blocking.
::::

Trong máy bạn có hai mươi demo, mỗi cái khoảng 200 dòng: một cái thử Redis, một cái thử Kafka, một cái làm login. Cái nào cũng chạy. Rồi đi phỏng vấn, người ta hỏi: "Hai lệnh chuyển 500.000 đ từ cùng một ví, bấm cùng lúc, thì chuyện gì xảy ra?" Bạn biết từ khoá để trả lời, nhưng không có đoạn code nào của mình để dẫn chứng.

Các demo rời không dạy được điều này vì tuần sau bạn không phải quay lại sửa chúng. Với một dự án lớn dần, thiết kế vội ở tuần này sẽ buộc bạn sửa ở tuần sau, và khi sửa bạn hiểu vì sao nó sai.

## Chuyển tiền cần transaction, lock, idempotency và outbox

Chuyển tiền là trừ ví này và cộng ví kia, thoạt nhìn chỉ cần hai câu SQL. Nhưng số dư sai một đồng cũng thấy ngay, nên bạn buộc phải làm cho đúng. Hai lệnh cùng lúc thì cần khoá. Mạng chập chờn làm khách bấm lại thì cần idempotency, để gửi hai lần vẫn chỉ trừ một lần. Báo cho service khác biết thì cần outbox, đọc số dư nhiều thì cần cache. Gần hết những gì vòng kỹ thuật hay hỏi nằm trong một chức năng mà một người tự làm được.

## Lộ trình sáu phase từ Java thuần tới microservices

```mermaid
flowchart LR
  P0["0. Java thuần"] --> P1["1. Một service + DB"] --> P2["2. Tin cậy khi retry"]
  P2 --> P3["3. Tách service"] --> P4["4. Gateway, auth"] --> P5["5. Vận hành"]
  P5 -.->|"tuỳ chọn"| P6["6. Mua trước trả sau"]
```

- Phase 0: `Money`, `Account`, `LedgerEntry`, `TransferService`, tất cả trong bộ nhớ, chưa có Spring.
- Phase 1: `wallet-service` với PostgreSQL, có REST cho tài khoản, số dư, chuyển tiền, và test bằng Testcontainers.
- Phase 2: client gửi lại request mà không bị trừ tiền hai lần. Phase này thêm `Idempotency-Key`, bảng outbox, cache Redis, giới hạn số lệnh mỗi phút.
- Phase 3: tách `payment-service` và `notification-service`, nối bằng Kafka, nạp tiền thành saga.
- Phase 4: `gateway` kiểm JWT, `auth-service`, và SSE để báo tiền về.
- Phase 5: Docker Compose, CI, log, metric, tracing, kiểm thử tải bằng k6.
- Phase 6 (tuỳ chọn): mua trước trả sau.

Bạn không cần làm hết. Xong phase 2 là đã có đủ nội dung để trình bày trong một buổi phỏng vấn mid.

## Chỉ tách microservices từ phase 3, khi một service đã chạy đúng

Ngày đầu ai cũng muốn dựng luôn năm service cho giống công ty lớn. Làm vậy thì mất mấy tuần với cấu hình Kafka và gateway mà chưa có lệnh chuyển tiền nào chạy đúng, và lỗi nào cũng phải đoán xem do code hay do mạng.

Ở phase 1 và 2, trừ và cộng nằm trong một transaction, database lo hết. Sang phase 3, nạp tiền đi qua hai service, transaction chung đó mất. Message có thể tới hai lần, tới muộn, hoặc tới sau khi bạn đã huỷ. Lúc đó bạn hiểu saga và outbox giải quyết vấn đề gì, và so sánh được thiết kế trước và sau khi tách.

Cũng sẽ có người hỏi sao không dùng WebFlux. Trong MiniWallet nó chỉ có mặt ở `gateway`, nơi chỉ chuyển tiếp, và ở SSE, nơi giữ nhiều kết nối lâu. Các service có `@Transactional` dùng Spring MVC với virtual thread. Gọi JPA trong handler WebFlux là chặn event loop, chỉ vài truy vấn chậm cũng đủ làm cả service ngừng phản hồi.

## Chia tiền trả góp thành nhiều kỳ mà không lệch đồng nào

Đây là một phần nhỏ của phase 6, để bạn hình dung khối lượng của mỗi bài. Khách mua món hàng 1.000.000 đ và trả làm ba kỳ. Số này không chia hết cho ba, nên phải chọn một kỳ nhận phần dư. Ở đây là kỳ cuối.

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

Tiền Việt không có đơn vị lẻ nên lưu bằng số nguyên đồng. Cái đáng viết nhất là dòng test ở cuối: tổng các kỳ luôn bằng giá đơn, với mọi giá và mọi số kỳ. Có test này thì ai sửa cách chia mà làm lệch tổng tiền cũng bị phát hiện ngay.

::::deep[Job thu kỳ chạy lại mà không trừ hai lần]
Mua trước trả sau là nền tảng trả cho cửa hàng trước, rồi thu lại của khách theo kỳ. Hạn mức được giữ bằng một câu update có điều kiện: `UPDATE credit_line SET used = used + :x WHERE credit_limit - used >= :x`.

Mỗi ngày một job lấy các kỳ `status = 'DUE' AND due_date <= hôm nay`. Với từng kỳ:

1. Gọi `wallet-service` trừ tiền, kèm key cố định `installment-{id}`. Đã trừ rồi mà gọi lại thì ví trả kết quả cũ. Ví chỉ lưu key khi trừ thành công. Nếu lưu cả lần "không đủ tiền" thì hôm sau khách nạp tiền rồi vẫn nhận lại lỗi cũ.
2. `UPDATE installment SET status = 'PAID' WHERE id = ? AND status = 'DUE'`. Trả về 0 dòng nghĩa là lượt khác đã làm xong.
3. Ví không đủ tiền thì để nguyên `DUE`. Quá hạn thì chuyển `OVERDUE`, phí trễ ghi thành một dòng sổ cái riêng.

Khoá job bằng Quartz cluster hay ShedLock chỉ làm việc chạy trùng ít đi. Chống trừ hai lần là nhờ key và câu update có điều kiện. Ngoài đời đây là cho vay, cần giấy phép và KYC, còn dự án này chỉ dùng tiền giả.
::::

## Tự viết logic chuyển tiền, giao code khung cho AI agent

Agent viết được cả dự án này trong một buổi chiều, nhưng khi đó bạn có code chạy được mà không giải thích được. Vì vậy hãy chia việc như sau. `pom.xml`, Docker Compose, giao diện React, dữ liệu test thì giao cho nó. Logic chuyển tiền, chỗ mở và đóng transaction, câu SQL, và test chứng minh hai lệnh tranh nhau thì tự gõ.

Xong mỗi bài, bỏ thử cái khoá hoặc cái index ra và xem nó hỏng thế nào. Rồi đóng file, nói to hai phút như đang trả lời. Chỗ nào trả lời chưa trôi chảy thì nhờ agent hỏi tiếp bằng prompt này:

```text
Bạn là người phỏng vấn senior Java backend. Dưới đây là code TÔI tự viết
cho MiniWallet và ba câu hỏi của bài thực hành.
- Hỏi từng câu, chờ tôi trả lời rồi mới hỏi tiếp; hỏi vặn chỗ mơ hồ.
- KHÔNG viết lời giải, KHÔNG sửa code hộ tôi; chỉ ra dòng đáng ngờ.
- Cuối buổi: chấm từng câu 1–5 và nêu 2 điểm cần ôn lại.
```

Các bài thực hành xếp theo phase ở [trang bài tập](https://steelreed.com/project/). Bài đầu là viết `Money` và thấy nó hỏng trong `HashSet`, tối nay làm được luôn.

## Bài tập

### Bài 1: Chọn microservices ngay hay một service trước

Agent đưa hai kế hoạch. Một là dựng đủ gateway, auth, wallet, payment, notification và Kafka ngay tuần đầu. Hai là một `wallet-service` với PostgreSQL, tách sau. Bạn chọn cái nào, vì sao, và khi nào thì bạn đổi ý?

::::deep[Lời giải Bài 1]
Chọn cách thứ hai. Tuần đầu bạn chưa biết ranh giới nằm ở đâu, chia ra lúc này là đoán, và đoán sai thì sửa giữa hai service tốn hơn nhiều so với sửa giữa hai package.

Đổi ý khi có lý do cụ thể: hai nhóm cần deploy độc lập, hoặc một phần phải chịu tải khác hẳn phần còn lại. Với dự án một người thì lý do hợp lệ là để học, và phase 3 dành cho việc đó.
::::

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
