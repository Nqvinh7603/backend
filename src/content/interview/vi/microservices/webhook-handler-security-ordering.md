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

Webhook là bên thứ ba gọi vào mình khi có việc, polling là mình hỏi họ định kỳ. Webhook nhanh hơn nhưng có thể mất, trùng, sai thứ tự.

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

## 1. Hai dòng log cùng một event id

Lần đầu handler xử lý xong nhưng trả lời chậm. Bên gửi tưởng hỏng nên gửi lại, code mà cộng tiền cả hai lần thì khách được cộng đôi.

Đặt unique constraint trên cột event id. Lần thứ hai insert bị trùng thì trả 2xx rồi thôi. Để ít bị gửi lại, handler chỉ lưu nguyên văn và trả lời, phần nghiệp vụ để worker làm.

## 2. Ai cũng gọi được endpoint này

URL webhook nằm trên internet, nên trước khi tin nội dung phải kiểm:

1. Tính chữ ký trên body thô. Parse JSON rồi ghi lại có thể đổi khoảng trắng, chữ ký sẽ sai.
2. So bằng hàm có thời gian hằng như `MessageDigest.isEqual`.
3. Timestamp quá cũ thì từ chối, chặn kẻ chép request thật gửi lại.

Lọc thêm theo IP nguồn cũng tốt, nhưng đừng chỉ dựa vào nó.

## 3. `refunded` tới trước `succeeded`

Đơn đang `PENDING` thì nhận event hoàn tiền. Câu UPDATE này cho đi thẳng sang `REFUNDED`:

```sql
UPDATE payment SET status = 'REFUNDED', version = version + 1
WHERE id = ? AND status IN ('SUCCEEDED', 'PENDING');
```

`succeeded` tới sau chỉ được đổi đơn đang `PENDING`, nên trúng 0 dòng, trạng thái không lùi. Event không khớp thì gọi API hỏi nhà cung cấp. Trả 500 chỉ làm họ gửi lại đúng event đó, thứ tự vẫn vậy.

## Câu hỏi nối tiếp

- **Endpoint chết một giờ thì sao?** Họ gửi lại có giới hạn, phần mất do job polling và đối soát bù.
- **Trả 2xx rồi mà worker lỗi?** Bản nguyên văn đã nằm trong DB nên worker chạy lại từ đó.
- **Bẫy:** Viết như thể event nào cũng tới một lần, đúng thứ tự thì chạy thử vẫn ổn, lên prod mới cộng tiền hai lần.
