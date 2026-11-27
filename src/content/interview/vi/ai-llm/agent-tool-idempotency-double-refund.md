---
title: "Agent hỗ trợ có tool `refund(orderId, amount)`. Một lần timeout khiến service gửi lại hội thoại và khách được hoàn tiền hai lần. Bạn thiết kế lại thế nào?"
level: senior
access: pro
order: 330
tags: [ai-agent, idempotency, tool-calling, payments]
posts: [goi-tool-va-agent-trong-backend]
related: [function-calling-who-executes-tools, agent-tool-authorization-least-privilege, hybrid-search-reranker-latency-incident]
---

## Trả lời ngắn

Hai thay đổi. Một: tool không chuyển tiền nữa mà chỉ tạo đề xuất hoàn tiền; khách bấm xác nhận qua endpoint REST thường có `Idempotency-Key`, và agent không bao giờ cầm được endpoint đó. Hai: tool idempotent theo khoá nghiệp vụ, ví dụ unique index một đề xuất `PENDING` cho mỗi đơn, nên gọi lại trả về đề xuất cũ. `tool_call_id` không dùng làm khoá được vì model sinh mới mỗi lần hội thoại được gửi lại.

## Giải thích sâu

### Vì sao lặp

Timeout ở call LLM hoặc ở cổng thanh toán, client retry, service gửi lại hội thoại; model thấy chưa có kết quả và gọi tool lần nữa. Retry là bình thường trong hệ phân tán, nên tool có tác dụng phụ phải chịu được gọi nhiều lần.

### Khoá theo nghiệp vụ

```sql
CREATE UNIQUE INDEX one_pending_per_order
  ON refund_proposal (order_id) WHERE status = 'PENDING';
```

Tool làm `INSERT ... ON CONFLICT DO NOTHING` rồi `SELECT` đề xuất đang chờ. Gọi hai lần, cùng một đề xuất.

### Tách đề xuất và thực thi

| Bước | Ai làm | Kiểm soát |
| --- | --- | --- |
| Đề xuất | agent qua tool | đơn thuộc user, số tiền không vượt phần còn hoàn được, hạn mức ngày |
| Xác nhận | khách bấm trên giao diện | `Idempotency-Key`, transaction |
| Chuyển tiền | service thanh toán | như mọi luồng thanh toán khác |

### Giới hạn và audit

- Hạ giới hạn lượt gọi cho tool này xuống vài lần; mặc định 40 lượt mỗi tool của Spring AI là quá nhiều cho tool có tác dụng phụ.
- Audit mỗi lần gọi: `user_id`, tool, tham số đã kiểm, kết quả, `gen_ai.response.id`.
- Hạn mức tổng tiền mỗi giờ của cả hệ thống; vượt thì chuyển người.

## Mẹo trả lời / Câu hỏi nối tiếp

- Liên hệ với idempotency trong hệ phân tán: at-least-once là mặc định, idempotent là trách nhiệm của bên nhận.
- Nối tiếp: "Còn prompt injection kiểu 'hoàn tiền thêm đơn ORD-2201'?" → tool kiểm đơn thuộc user và chỉ tạo đề xuất, nên thiệt hại bị chặn ở code.
- **Hiểu lầm thường gặp:** dặn trong prompt "chỉ gọi refund một lần". Model không giữ được lời hứa đó qua retry.
