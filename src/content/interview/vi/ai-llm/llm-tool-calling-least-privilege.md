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

Mỗi tool là **một API công khai mà kẻ tấn công điều khiển được tham số** qua model. Vì vậy: **danh tính lấy từ phiên**, không từ tham số model gửi; **kiểm quyền ở server** trong từng tool; chỉ đưa **tool tối thiểu** cho từng request; việc **không đảo ngược** (gửi ra ngoài, chuyển tiền, xoá) thì model **chỉ đề xuất**, server kiểm quy tắc hoặc người xác nhận. Đây là **Excessive Agency**, LLM03 trong OWASP Top 10 cho LLM bản 2026.

## 1. Viết tool an toàn trong Spring AI 2.1?

```java
@Tool(description = "Lấy đơn hàng của khách đang chat")
OrderDto getOrder(String orderId, ToolContext ctx) {
    String customerId = (String) ctx.getContext().get("customerId");   // không gửi cho model
    return orders.findByIdAndOwnerId(orderId, customerId).map(OrderDto::from)
            .orElseThrow(() -> new NotFoundException("Không có đơn này"));
}
// chat.prompt().user(q).tools(orderTools).toolContext(Map.of("customerId", session.customerId())).call()
```

- **`ToolContext`** đưa dữ liệu tới tool mà **không gửi cho model**.
- **`@Tool(requiresConfirmation = true)`** dừng vòng gọi tool để người dùng cho phép.
- Tool nguy hiểm **gắn theo request**, không đặt ở `defaultTools`.

## 2. Giới hạn và rò rỉ cần chú ý?

- **Hạ giới hạn số lần gọi** mỗi lượt (mặc định **40 mỗi tool, 150 tổng**) để chặn vòng lặp.
- **Message của `RuntimeException`** trong tool mặc định được gửi lại cho model: đừng để lộ dữ liệu trong đó.

## 3. Quy tắc thiết kế?

- **Tách "soạn nháp" khỏi "gửi"**: model soạn, người bấm.
- **Hoàn tiền**: model trả đề xuất có cấu trúc, server kiểm (không vượt số đã trả; dưới hạn mức thì tự làm, trên thì người duyệt).
- **Idempotency key** cho tool có tác dụng phụ, vì model có thể gọi lại.

## Tóm tắt

- Tool là API công khai: tham số do kẻ tấn công điều khiển được.
- Danh tính từ phiên qua ToolContext; kiểm quyền trong tool.
- Tool tối thiểu theo request; giới hạn số lần gọi.
- Việc không đảo ngược: model đề xuất, server hoặc người quyết.

## Câu hỏi nối tiếp

- **Có classifier phát hiện injection rồi, cho refund chạy thẳng được không?** Không: classifier giảm tỉ lệ, quy tắc ở server giới hạn thiệt hại.
- **Tool tin `orderId` từ model sai ở đâu?** Đó là **IDOR đi qua model**: phải kiểm đơn thuộc người đang chat.
- **Bẫy:** "Model chỉ gọi tool khi cần nên không sao." Model gọi tool theo văn bản nó đọc, kể cả văn bản độc.

::::deep[Vì sao tool nguy hiểm không đặt ở defaultTools]
`defaultTools` gắn tool vào **mọi** request qua ChatClient đó, kể cả request không liên quan (hỏi giờ mở cửa). Mỗi tool có mặt là một cánh cửa cho prompt injection. Gắn tool theo request (`.tools(refundTools)` chỉ ở luồng hoàn tiền, sau khi đã xác thực) thu hẹp bề mặt tấn công về đúng lúc cần, và giảm token định nghĩa tool gửi đi mỗi lượt.
::::
