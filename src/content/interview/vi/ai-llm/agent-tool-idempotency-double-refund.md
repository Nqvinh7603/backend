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
  question: "Tool `refund` bị gọi hai lần sau khi service gửi lại hội thoại vì timeout. Vì sao dùng `tool_call_id` làm khoá idempotency không cứu được?"
  options:
    - "Vì `tool_call_id` quá dài để làm unique index trong database"
    - "Vì provider không bao giờ trả `tool_call_id` cho tool có tham số"
    - "Vì model sinh `tool_call_id` mới mỗi lần hội thoại được gửi lại"
    - "Vì idempotency chỉ áp dụng cho request HTTP, không cho tool"
  answer: 2
  why: "Gửi lại hội thoại là một lượt sinh mới nên id cũng mới; khoá phải là nghiệp vụ, ví dụ một đề xuất `PENDING` mỗi đơn. Tốt hơn nữa, tool chỉ tạo đề xuất, tiền chỉ đi khi khách xác nhận."
  wrong:
    - "`tool_call_id` chỉ là một chuỗi ngắn, đánh unique index bình thường. Vấn đề là giá trị của nó đổi sau mỗi lần sinh lại."
    - "Provider trả id cho mọi tool call, có tham số hay không. Id có đó, chỉ là không ổn định giữa hai lần sinh."
    - "Idempotency áp dụng cho mọi thao tác có tác dụng phụ, tool chuyển tiền càng cần. Chỉ là phải chọn đúng khoá."
---

## Trả lời ngắn

Tool **không chuyển tiền**, chỉ **tạo đề xuất hoàn tiền**; tiền chỉ đi khi **khách bấm xác nhận**. Tool **idempotent theo khoá nghiệp vụ**, nên model gọi lặp vẫn chỉ ra một đề xuất.

```mermaid
flowchart TD
  M["Model gọi refund 2 lần"] --> T["Tool tạo đề xuất"]
  T -->|"unique: 1 PENDING/đơn"| P["Trả đề xuất cũ"]
  P --> K["Khách bấm xác nhận"]
  K -->|"REST + Idempotency-Key"| R["Chuyển tiền 1 lần"]
```

**3 ý phải nói:**

1. Agent không cầm được endpoint chuyển tiền.
2. `tool_call_id` không dùng làm khoá được.
3. Thêm hạn mức tiền và audit.

## 1. Vì sao tool bị gọi lặp?

Giống nhắn tin đặt hàng mà mạng chập chờn: không thấy "đã gửi" nên bấm gửi lại, cửa hàng nhận hai đơn. Service gửi lại hội thoại khi timeout, model sinh lời gọi mới với **id mới**, nên khoá theo `tool_call_id` không nhận ra trùng.

## 2. Khoá idempotency theo nghiệp vụ

Mỗi đơn chỉ có tối đa một đề xuất hoàn tiền đang chờ:

```sql
CREATE UNIQUE INDEX one_pending_refund ON refund_proposal(order_id) WHERE status = 'PENDING';
-- gọi lần hai: INSERT trùng → trả lại đề xuất đã có
```

## 3. Tách đề xuất và thực thi

- Tool `proposeRefund` chỉ ghi đề xuất `PENDING`.
- Khách bấm xác nhận trên UI → endpoint REST thường có `Idempotency-Key` mới chuyển tiền.
- Agent không bao giờ có quyền gọi endpoint chuyển tiền.

## Câu hỏi nối tiếp

- **Giới hạn gì thêm?** Số lần gọi tool mỗi session, số tiền tối đa mỗi đề xuất.
- **Audit ghi gì?** Ai yêu cầu, hội thoại nào, tool nào, tham số, kết quả.
- **Bẫy:** "Dùng `tool_call_id` làm khoá idempotency là đủ." Gửi lại hội thoại sinh id mới, nên vẫn thành hai lệnh.
