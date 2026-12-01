---
title: "Gọi API tạo giao dịch bị timeout thì có gửi lại không, và claim idempotency key thế nào khi có lời gọi ra ngoài?"
level: senior
access: pro
order: 340
subtopic: resilience
tags: [idempotency, timeout, distributed-systems]
posts: [idempotency-trong-he-thong-phan-tan, timeout-retry-va-circuit-breaker]
related: [idempotency-distributed-systems, timeout-retry-backoff-jitter, payment-reconciliation-late-ipn, idempotency-key-rest-api]
quiz:
  question: "Gọi API tạo giao dịch trừ tiền tới cổng thanh toán bị timeout, và cổng không hỗ trợ idempotency key. Nên làm gì?"
  options:
    - "Gửi lại ngay, vì timeout nghĩa là giao dịch đã thất bại"
    - "Báo khách thanh toán thất bại và cho họ bấm thanh toán lại"
    - "Huỷ đơn rồi tạo giao dịch mới với mã tham chiếu mới"
    - "Hỏi trạng thái theo mã tham chiếu, đánh dấu `UNKNOWN`, để đối soát chốt"
  answer: 3
  why: "Timeout là không biết: cổng có thể đã trừ tiền. Gửi lại hoặc cho khách trả lại khi không có key là cách trừ tiền hai lần; phải hỏi trạng thái và để đối soát chốt."
---

## Trả lời ngắn

**Timeout nghĩa là "không biết"**: bên kia có thể đã tạo giao dịch. Chỉ gửi lại khi có **idempotency key**; không có key thì **hỏi trạng thái** theo mã tham chiếu của mình, đánh dấu **`UNKNOWN`** và để **đối soát** giải quyết.

```mermaid
flowchart TD
  T["Gọi ngoài bị timeout"] --> K["Có idempotency key?"]
  K -->|"có"| R["Gửi lại cùng key"]
  K -->|"không"| Q["Query trạng thái theo mã"]
  Q -->|"vẫn không rõ"| U["UNKNOWN, chờ đối soát"]
```

**3 ý phải nói:**

1. **Timeout là "không biết"**, không phải thất bại; gửi lại khi không có key là cách **trừ tiền khách hai lần**.
2. Nghiệp vụ nằm trong **một DB**: claim key, đổi dữ liệu và response **commit cùng một transaction**.
3. Có gọi ra ngoài: **hai pha IN_PROGRESS → COMPLETED**, không giữ transaction lúc chờ HTTP; key kẹt thì **lease hết hạn**, body khác thì so **fingerprint**.

## 1. Khi mọi thứ nằm trong một DB?

Claim key, thay đổi dữ liệu và response **commit cùng một transaction**; request trùng tự chờ ở unique index. Cách này chỉ đúng khi **không có I/O ra ngoài**. Bảng key, mã 409/422 và TTL ở câu [Idempotency key cho REST API](/interview/web-api/idempotency-key-rest-api/); idempotency nói chung ở câu [Idempotency là gì](/interview/microservices/idempotency-distributed-systems/).

## 2. Khi có lời gọi ra ngoài: hai pha

```text
1. INSERT idempotency_key(key, status=IN_PROGRESS, locked_until=now()+30s)  -- commit
2. Gọi API ngoài, truyền chính key đó (header Idempotency-Key)
3. UPDATE status=COMPLETED, response=...                                     -- commit
```

Không giữ transaction mở trong lúc chờ HTTP. Cần xử lý:

- Request trùng khi key **đang IN_PROGRESS** → `409`; cùng key khác body (so **fingerprint**) → `422`, như phía server thông thường.
- Key **kẹt** vì process chết giữa bước 2 và 3 → lease hết hạn cho lần sau tiếp tục; an toàn **chỉ vì** lời gọi ngoài cũng idempotent theo key.

## 3. Timeout nào retry an toàn hơn?

- **Connect timeout**: request chưa đi → retry an toàn hơn.
- **Read timeout**: request có thể đã xử lý → chỉ retry khi có key.

## 4. Một bug thật

- Người dùng báo "phòng đã có người đặt" dù vừa đặt thành công.
- Lần retry chạy lại toàn bộ luồng, thấy các đêm đã BOOKED **bởi chính lần đầu**.
- Sửa: unique `(user_id, request_id)`, **claim trước khi lock availability**, lần lặp trả lại booking cũ.

## Câu hỏi nối tiếp

- **Đối tác không hỗ trợ idempotency key?** Truyền mã tham chiếu của mình làm unique id ở bên kia nếu được; không thì chỉ query trạng thái, không gửi lại.
- **Bẫy:** "Timeout là thất bại, cứ gửi lại." Đó là cách trừ tiền khách hai lần.

::::deep[Quy trình cho trạng thái UNKNOWN]
`UNKNOWN` không được để người dùng tự bấm lại. Cần một job định kỳ **query trạng thái** ở bên kia theo mã tham chiếu của mình, chuyển sang `SUCCESS`/`FAILED` khi có câu trả lời, và sau N lần vẫn không rõ thì đưa vào **đối soát** (so file giao dịch cuối ngày). Màn hình người dùng hiện "đang xử lý" và gửi thông báo khi có kết quả.
::::
