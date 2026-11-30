---
title: "Gọi API tạo giao dịch bị timeout thì có gửi lại không, và claim idempotency key thế nào khi có lời gọi ra ngoài?"
level: senior
access: pro
order: 340
subtopic: resilience
tags: [idempotency, timeout, distributed-systems]
posts: [idempotency-trong-he-thong-phan-tan, timeout-retry-va-circuit-breaker]
related: [idempotency-distributed-systems, timeout-retry-backoff-jitter, payment-reconciliation-late-ipn, idempotency-key-rest-api]
---

## Trả lời ngắn

**Timeout nghĩa là "không biết"**: bên kia có thể đã tạo giao dịch. Chỉ gửi lại khi có **idempotency key** (cùng key, bên kia trả kết quả cũ); không có key thì **hỏi trạng thái** theo mã tham chiếu của mình, đánh dấu **`UNKNOWN`** và để đối soát giải quyết. Phía mình: nghiệp vụ trong một DB thì claim key **trong cùng transaction**; có gọi ra ngoài thì dùng **hai pha IN_PROGRESS → COMPLETED**.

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

## Tóm tắt

- Timeout là "không biết", không phải "thất bại".
- Có key mới gửi lại; không có thì query trạng thái và đối soát.
- Một DB: claim key trong cùng transaction.
- Gọi ngoài: hai pha với lease và fingerprint.

## Câu hỏi nối tiếp

- **Đối tác không hỗ trợ idempotency key?** Truyền mã tham chiếu của mình làm unique id ở bên kia nếu được; không thì chỉ query trạng thái, không gửi lại.
- **Bẫy:** "Timeout là thất bại, cứ gửi lại." Đó là cách trừ tiền khách hai lần.

::::deep[Quy trình cho trạng thái UNKNOWN]
`UNKNOWN` không được để người dùng tự bấm lại. Cần một job định kỳ **query trạng thái** ở bên kia theo mã tham chiếu của mình, chuyển sang `SUCCESS`/`FAILED` khi có câu trả lời, và sau N lần vẫn không rõ thì đưa vào **đối soát** (so file giao dịch cuối ngày). Màn hình người dùng hiện "đang xử lý" và gửi thông báo khi có kết quả.
::::
