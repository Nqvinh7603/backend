---
title: "Agent hỗ trợ có tool `refund(orderId, amount)`. Một lần timeout khiến service gửi lại hội thoại và khách được hoàn tiền hai lần. Bạn thiết kế lại thế nào?"
level: senior
access: pro
order: 410
subtopic: agents-tools
tags: [ai-agent, idempotency, tool-calling, payments]
posts: [goi-tool-va-agent-trong-backend]
related: [function-calling-who-executes-tools, agent-tool-authorization-least-privilege, llm-reduce-latency-p99]
quiz:
  question: "Tool `refund` bị gọi hai lần sau khi service gửi lại hội thoại vì timeout. Vì sao dùng `tool_call_id` làm khoá idempotency không chặn được lần gọi thứ hai?"
  options:
    - "Vì `tool_call_id` quá dài để làm unique index trong database"
    - "Vì provider không bao giờ trả `tool_call_id` cho tool có tham số"
    - "Vì model sinh `tool_call_id` mới mỗi lần hội thoại được gửi lại"
    - "Vì idempotency chỉ áp dụng cho request HTTP, không cho tool"
  answer: 2
  why: "Gửi lại hội thoại là một lượt sinh mới nên id cũng mới; khoá phải là nghiệp vụ, ví dụ một đề xuất `PENDING` mỗi đơn. Tốt hơn nữa, tool chỉ tạo đề xuất, tiền chỉ được hoàn khi khách xác nhận."
  wrong:
    - "`tool_call_id` chỉ là một chuỗi ngắn, đánh unique index bình thường. Vấn đề là giá trị của nó đổi sau mỗi lần sinh lại."
    - "Provider trả id cho mọi tool call, có tham số hay không. Id có đó, chỉ là không ổn định giữa hai lần sinh."
    - "Idempotency áp dụng cho mọi thao tác có tác dụng phụ, tool chuyển tiền càng cần. Chỉ là phải chọn đúng khoá."
---

## Trả lời ngắn

Tool chỉ tạo đề xuất hoàn tiền, khách bấm xác nhận thì tiền mới đi. Mỗi đơn có tối đa một đề xuất đang chờ, model gọi lặp cũng không sinh thêm.

```mermaid
flowchart TD
  M["Model gọi refund 2 lần"] --> T["Tool tạo đề xuất"]
  T -->|"unique: 1 PENDING/đơn"| P["Trả đề xuất cũ"]
  P --> K["Khách bấm xác nhận"]
  K -->|"REST + Idempotency-Key"| R["Chuyển tiền 1 lần"]
```

**3 ý phải nói:**

1. Agent không gọi được endpoint chuyển tiền.
2. `tool_call_id` không dùng làm khoá được.
3. Có hạn mức tiền và ghi audit.

## 1. Vì sao `tool_call_id` không chống trùng được

Lượt đầu model gọi `refund`, tool chạy và tiền đã đi. Tới bước model viết câu trả lời thì timeout, service gửi lại hội thoại từ đầu. Trong hội thoại đó chưa có kết quả hoàn tiền nào, nên model lại gọi `refund`.

Mở log ra sẽ thấy hai `tool_call_id` khác nhau, vì mỗi lượt sinh tạo id mới. Khoá chống trùng dựa vào id này sẽ coi đây là hai việc riêng.

## 2. Chống trùng bằng unique index theo mã đơn

Thứ không đổi giữa hai lượt là mã đơn. Đặt luật ngay ở database:

```sql
CREATE UNIQUE INDEX one_pending_refund ON refund_proposal(order_id) WHERE status = 'PENDING';
-- gọi lần hai: INSERT trùng → trả lại đề xuất đã có
```

Hai lời gọi có tới cùng lúc thì index cũng chỉ cho một dòng `PENDING` lọt vào.

## 3. Tool chỉ đề xuất, khách xác nhận mới chuyển tiền

Đổi tool thành `proposeRefund`, chỉ ghi một dòng đề xuất. Giao diện hiện số tiền, khách bấm xác nhận, trình duyệt gọi một endpoint REST bình thường kèm `Idempotency-Key`. Bấm hai lần vẫn chỉ chuyển một lần. Token cấp cho agent không gọi được endpoint này.

Đổi lại, khách phải bấm thêm một nút. Với tiền thì đáng.

## Câu hỏi nối tiếp

- **Giới hạn thêm những gì?** Số lần gọi tool mỗi session và số tiền tối đa mỗi đề xuất.
- **Audit ghi gì?** Ai yêu cầu, hội thoại nào, tool nào, tham số và kết quả.
- **Bẫy:** Có unique index rồi mà quên kiểm lúc chuyển tiền. Đề xuất đầu xong thì hết `PENDING`, model tạo được đề xuất thứ hai. Endpoint phải so tổng đã hoàn với số tiền của đơn.
