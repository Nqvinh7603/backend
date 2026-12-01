---
title: "Webhook khác polling thế nào, và handler webhook cần chống trùng, giả mạo, lệch thứ tự ra sao?"
level: mid
access: pro
order: 520
subtopic: integrations
tags: [webhook, integration, idempotency, security]
posts: [tich-hop-api-ben-thu-ba]
related: [payment-ipn-vs-return-url, idempotency-distributed-systems, third-party-api-integration-adapter, webhook-replay-protection-secret-rotation]
quiz:
  question: "Webhook `payment.succeeded` tới sau `payment.refunded` của cùng giao dịch. Handler nên làm gì?"
  options:
    - "Áp theo thứ tự nhận, nên đơn quay về trạng thái đã thanh toán"
    - "Trả 500 để nhà cung cấp gửi lại cho đúng thứ tự"
    - "Xoá event refunded rồi áp lại cả hai theo timestamp"
    - "UPDATE có điều kiện chỉ đi tiến; event cũ không kéo lùi được"
  answer: 3
  why: "Webhook có thể lệch thứ tự, nên state machine chỉ cho đi tiến bằng UPDATE có điều kiện; event lệch thì hỏi lại nhà cung cấp. Trả 500 không làm họ gửi đúng thứ tự, chỉ gây gửi lại vô ích."
---

## Trả lời ngắn

**Webhook** là bên thứ ba chủ động gọi endpoint của mình khi có sự kiện; nhanh nhưng có thể **mất, trùng, sai thứ tự**, nên webhook là **đường chính**, polling là **lưới an toàn**. Handler **kiểm chữ ký trên body thô**, **dedupe theo event id**, lưu rồi trả 2xx nhanh, và chỉ cho **state machine đi tiến**.

```mermaid
flowchart TD
  W["Webhook tới"] --> S["Kiểm chữ ký body thô"]
  S --> D["Dedupe theo event id"]
  D --> R["Lưu nguyên văn, trả 2xx"]
  R --> M["State machine chỉ đi tiến"]
  P["Polling, đối soát"] -->|"lưới an toàn"| M
```

**3 ý phải nói:**

1. Webhook giao **at-least-once**, có thể **mất, trùng, sai thứ tự**: webhook là **đường chính**, polling/đối soát là **lưới an toàn**.
2. Handler: **chữ ký trên body thô** + timestamp chống phát lại, **dedupe theo event id** (unique constraint), lưu thô và **trả 2xx nhanh**.
3. Chuyển trạng thái bằng **UPDATE có điều kiện**, chỉ đi tiến; event lệch trạng thái thì **hỏi lại nhà cung cấp**.

## 1. Vì sao handler phải idempotent?

- Bên gửi giao theo **at-least-once**: không nhận phản hồi hợp lệ kịp thì gửi lại (cổng kiểu VNPay gửi lại **khoảng 10 lần trong 5 phút**).
- Có khi **hai bản tới cùng lúc**.
- Không idempotent thì cộng tiền hai lần, trừ kho hai lần.

## 2. Checklist bảo vệ endpoint?

- Kiểm chữ ký trên **body thô**, so sánh **thời gian hằng**, ký kèm **timestamp** để chặn phát lại. Nonce, cửa sổ thời gian và xoay secret ở câu [Chống replay cho webhook và xoay secret](/interview/security/webhook-replay-protection-secret-rotation/).
- **Dedupe theo event id** với unique constraint.
- Lọc IP nguồn chỉ là **lớp phụ**.
- **Lưu nguyên văn, trả 2xx nhanh**, xử lý bất đồng bộ.
- Trả **đúng mã theo tài liệu**, vì nó quyết định họ có retry không.

## 3. Event `refunded` tới trước `succeeded`?

Không áp theo thứ tự tới; chuyển trạng thái bằng UPDATE có điều kiện:

```sql
UPDATE payment SET status = 'REFUNDED', version = version + 1
WHERE id = ? AND status IN ('SUCCEEDED', 'PENDING');
```

- Event cũ tới sau (`succeeded` khi đã `REFUNDED`) bị **bỏ qua**, không ghi đè.
- Event không khớp trạng thái hiện tại là **tín hiệu**: gọi API nhà cung cấp lấy trạng thái mới nhất, áp qua cùng hàm cập nhật.

## Câu hỏi nối tiếp

- **Endpoint webhook chết 1 giờ?** Họ retry có giới hạn; job polling/đối soát lấp phần mất.
- **Handler chậm vì logic nghiệp vụ?** Tách nhận (ghi inbox) và xử lý (worker), handler không bao giờ chờ nghiệp vụ.
- **Bẫy:** "Webhook có thứ tự và chỉ tới một lần." Hầu như không nhà cung cấp nào cam kết điều đó.

::::deep[Vì sao phải ký trên body thô]
Chữ ký được tính trên **đúng chuỗi byte** bên gửi đã gửi. Nếu framework parse JSON thành object rồi bạn serialize lại để kiểm, thứ tự field, khoảng trắng, cách escape Unicode hay số thực có thể khác một byte, và chữ ký sai dù dữ liệu đúng. Đọc body thô (ví dụ `@RequestBody byte[]` hoặc `String`), kiểm chữ ký, rồi mới parse. Lưu nguyên văn còn giúp điều tra và replay sau này.
::::
