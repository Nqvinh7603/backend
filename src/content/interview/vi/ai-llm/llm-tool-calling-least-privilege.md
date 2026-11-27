---
title: "Cho LLM gọi tool trong backend: thiết kế quyền và xác nhận thế nào cho an toàn?"
level: senior
access: pro
order: 80
tags: [llm-security, tool-calling, excessive-agency, least-privilege, spring-ai]
posts: [prompt-injection-va-bao-mat-ung-dung-llm, phan-quyen-rbac-sso-va-oauth2]
related: [prompt-injection-what-and-why, idor-object-level-authorization]
---

## Trả lời ngắn

Mỗi tool là một API công khai mà kẻ tấn công điều khiển được tham số qua model. Vì vậy: danh tính lấy từ phiên, không từ tham số model gửi; kiểm quyền ở server trong từng tool; chỉ đưa tool tối thiểu cho từng request; việc không đảo ngược (gửi ra ngoài, chuyển tiền, xoá) thì model chỉ đề xuất, server kiểm quy tắc hoặc người xác nhận. Đây là Excessive Agency, LLM03 trong OWASP Top 10 cho LLM bản 2026.

## Giải thích sâu

### Trong Spring AI 2.1

```java
@Tool(description = "Lấy đơn hàng của khách đang chat")
OrderDto getOrder(String orderId, ToolContext ctx) {
    String customerId = (String) ctx.getContext().get("customerId");   // không gửi cho model
    return orders.findByIdAndOwnerId(orderId, customerId).map(OrderDto::from)
            .orElseThrow(() -> new NotFoundException("Không có đơn này"));
}
// chat.prompt().user(q).tools(orderTools).toolContext(Map.of("customerId", session.customerId())).call()
```

- `ToolContext` đưa dữ liệu tới tool mà không gửi cho model.
- `@Tool(requiresConfirmation = true)` dừng vòng gọi tool để người dùng cho phép.
- Tool nguy hiểm gắn theo request, không đặt ở `defaultTools`.
- Hạ giới hạn số lần gọi tool mỗi lượt (mặc định 40 mỗi tool, 150 tổng) để chặn vòng lặp.
- Message của `RuntimeException` trong tool mặc định được gửi lại cho model: đừng để lộ dữ liệu trong đó.

### Quy tắc thiết kế

- Tách "soạn nháp" khỏi "gửi": model soạn, người bấm.
- Hoàn tiền: model trả đề xuất có cấu trúc, server kiểm (không vượt số đã trả, dưới hạn mức thì tự làm, trên thì người duyệt).
- Idempotency key cho tool có tác dụng phụ, vì model có thể gọi lại.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Có classifier phát hiện injection rồi, cho tool refund chạy thẳng được không?" → không; classifier giảm tỉ lệ, quy tắc ở server giới hạn thiệt hại.
- Ý ghi điểm: nhận ra tool tin `orderId` từ model là IDOR đi qua model.
