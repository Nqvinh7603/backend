---
title: "Agent hỗ trợ có tool `refund(orderId, amount)`. Một lần timeout khiến service gửi lại hội thoại và khách được hoàn tiền hai lần. Bạn thiết kế lại thế nào?"
level: senior
access: pro
order: 530
subtopic: agents-tools
tags: [ai-agent, idempotency, tool-calling, payments]
posts: [goi-tool-va-agent-trong-backend]
related: [function-calling-who-executes-tools, agent-tool-authorization-least-privilege, llm-reduce-latency-p99]
---

## Trả lời ngắn

Hai thay đổi. **Một**: tool **không chuyển tiền** mà chỉ **tạo đề xuất hoàn tiền**; khách bấm xác nhận qua endpoint REST thường có `Idempotency-Key`, agent **không bao giờ cầm được** endpoint đó. **Hai**: tool **idempotent theo khoá nghiệp vụ** (unique index một đề xuất `PENDING` mỗi đơn), gọi lại trả đề xuất cũ. **`tool_call_id` không dùng làm khoá được** vì model sinh mới mỗi lần hội thoại được gửi lại.

## 1. Vì sao tool bị gọi lặp?

- **Timeout** ở call LLM hoặc ở cổng thanh toán → client retry → service **gửi lại hội thoại**.
- Model thấy chưa có kết quả và **gọi tool lần nữa**.
- Retry là bình thường trong hệ phân tán: tool có tác dụng phụ **phải chịu được gọi nhiều lần**.

## 2. Khoá idempotency theo nghiệp vụ

```sql
CREATE UNIQUE INDEX one_pending_per_order
  ON refund_proposal (order_id) WHERE status = 'PENDING';
```

Tool làm `INSERT ... ON CONFLICT DO NOTHING` rồi `SELECT` đề xuất đang chờ: **gọi hai lần, cùng một đề xuất**.

## 3. Tách đề xuất và thực thi

| Bước | Ai làm | Kiểm soát |
|---|---|---|
| Đề xuất | Agent qua tool | Đơn thuộc user, số tiền không vượt phần còn hoàn được, hạn mức ngày |
| Xác nhận | Khách bấm trên giao diện | `Idempotency-Key`, transaction |
| Chuyển tiền | Service thanh toán | Như mọi luồng thanh toán khác |

## 4. Giới hạn và audit

- **Hạ giới hạn lượt gọi** cho tool này xuống vài lần; mặc định **40 lượt mỗi tool** của Spring AI là quá nhiều cho tool có tác dụng phụ.
- **Audit** mỗi lần gọi: `user_id`, tool, tham số đã kiểm, kết quả, `gen_ai.response.id`.
- **Hạn mức tổng tiền mỗi giờ** của cả hệ thống; vượt thì chuyển người.

## Tóm tắt

- Tool chỉ đề xuất; tiền chỉ đi khi người xác nhận.
- Idempotent theo khoá nghiệp vụ, không theo `tool_call_id`.
- Giới hạn lượt gọi, hạn mức tiền, audit đầy đủ.
- At-least-once là mặc định; idempotent là trách nhiệm bên nhận.

## Câu hỏi nối tiếp

- **Prompt injection kiểu "hoàn tiền thêm đơn ORD-2201"?** Tool kiểm đơn thuộc user và chỉ tạo đề xuất, nên thiệt hại bị chặn ở code.
- **Sao không dùng `tool_call_id` làm khoá?** Mỗi lần gửi lại hội thoại, model sinh id mới cho cùng ý định.
- **Bẫy:** "Dặn trong prompt 'chỉ gọi refund một lần'." Model không giữ được lời hứa đó qua retry.

::::deep[Vì sao tách "đề xuất" khỏi "thực thi" là kiểm soát mạnh nhất]
Dù idempotency có lỗ hổng hay model bị dẫn dắt, tool đề xuất **không thể tự làm mất tiền**: tệ nhất là có một đề xuất sai chờ khách xác nhận. Endpoint thực thi là REST thường, đi qua xác thực của người dùng, `Idempotency-Key`, transaction và mọi kiểm soát đã có của luồng thanh toán. Đây là cùng nguyên tắc "người trong vòng lặp" (human in the loop) cho hành động không đảo ngược được.
::::
