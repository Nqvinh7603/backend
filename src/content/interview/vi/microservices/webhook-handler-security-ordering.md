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
  wrong:
    - "Thứ tự nhận không phải thứ tự xảy ra. Áp như vậy thì đơn đã hoàn tiền lại hiện là đã thanh toán."
    - "Nhà cung cấp chỉ gửi lại đúng event đó, không sắp lại thứ tự. Trả 500 chỉ tạo thêm lượt gửi lại vô ích."
    - "Refunded là trạng thái mới nhất và đã đúng, không có gì phải xoá. Chỉ cần không cho event cũ kéo trạng thái lùi lại."
---

## Trả lời ngắn

**Webhook** là bên thứ ba gọi vào endpoint của mình; có thể **mất, trùng, sai thứ tự**. Handler **kiểm chữ ký**, **chống trùng theo event id**, trả 2xx nhanh, và trạng thái **chỉ đi tiến**.

```mermaid
flowchart TD
  W["Webhook tới"] --> S["Kiểm chữ ký body thô"]
  S --> D["Dedupe theo event id"]
  D --> R["Lưu nguyên văn, trả 2xx"]
  R --> M["State machine chỉ đi tiến"]
  P["Polling, đối soát"] -->|"lưới an toàn"| M
```

**3 ý phải nói:**

1. Polling là lưới an toàn.
2. Kiểm chữ ký, chống trùng.
3. UPDATE có điều kiện, chỉ đi tiến.

## 1. Vì sao handler phải chống trùng?

Giống shipper giao hàng: không ai ký nhận thì họ quay lại giao lần nữa, có khi hai shipper cùng tới.

- Bên gửi không nhận phản hồi hợp lệ kịp thì **gửi lại** (số lần và khoảng cách tuỳ từng cổng).
- Không chống trùng thì cộng tiền hai lần, trừ kho hai lần.

## 2. Checklist bảo vệ endpoint?

- Kiểm chữ ký trên **body thô** (chưa parse), so trong thời gian hằng, kèm **timestamp** để chặn gửi lại bản cũ.
- **Chống trùng theo event id** bằng unique constraint.
- **Lưu nguyên văn, trả 2xx nhanh**, xử lý ở worker.
- Lọc IP nguồn chỉ là lớp phụ.

## 3. `refunded` tới trước `succeeded`?

Không áp theo thứ tự nhận; chuyển trạng thái bằng UPDATE có điều kiện:

```sql
UPDATE payment SET status = 'REFUNDED', version = version + 1
WHERE id = ? AND status IN ('SUCCEEDED', 'PENDING');
```

- `succeeded` tới sau khi đã `REFUNDED` bị **bỏ qua**, không kéo lùi trạng thái.
- Event lệch trạng thái thì **hỏi lại nhà cung cấp**. Trả 500 không làm họ gửi đúng thứ tự.

## Câu hỏi nối tiếp

- **Endpoint chết 1 giờ?** Họ retry có giới hạn; job polling, đối soát lấp phần mất.
- **Handler chậm vì logic nghiệp vụ?** Tách nhận (ghi inbox) và xử lý (worker); handler không chờ nghiệp vụ.
- **Bẫy:** "Webhook có thứ tự và chỉ tới một lần." Hầu như không nhà cung cấp nào cam kết điều đó.
