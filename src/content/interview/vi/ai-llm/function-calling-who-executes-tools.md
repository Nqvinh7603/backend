---
title: "Function calling (tool calling) hoạt động thế nào, và ai thực sự thực thi tool?"
level: mid
access: free
order: 320
tags: [tool-calling, function-calling, ai-agent, spring-ai]
posts: [goi-tool-va-agent-trong-backend]
related: [agent-tool-idempotency-double-refund, agent-tool-authorization-least-privilege, what-is-agents-md]
---

## Trả lời ngắn

Ứng dụng gửi cho model danh sách tool gồm tên, mô tả và JSON schema tham số. Model không chạy gì cả; nó trả về `tool_calls` gồm tên tool và tham số. Code của ứng dụng quyết định có chạy hay không, chạy, gửi kết quả lại, và lặp tới khi model trả lời không kèm tool call. Agent là vòng lặp đó với nhiều bước tự quyết.

## Giải thích sâu

### Vòng lặp

1. Request gồm hội thoại và định nghĩa tool.
2. Model trả `tool_calls`, ví dụ `proposeRefund("ORD-1042", 1500000)`.
3. Ứng dụng kiểm quyền và tham số, chạy tool, gửi kết quả về như một message.
4. Model đọc kết quả, gọi tool tiếp hoặc trả lời.

Mỗi lượt gửi lại toàn bộ hội thoại, nên số lượt quyết định token và độ trễ.

### Trong Spring AI 2.x

- Khai báo bằng `@Tool(description = ...)` và `@ToolParam`; truyền vào bằng `.tools(...)`.
- `ToolCallingAdvisor` được tự đăng ký trong `ChatClient` và lo cả vòng lặp; `ToolCallingManager` chạy tool.
- `ToolContext` mang dữ liệu không gửi cho model, như `userId`, `tenantId`.
- Giới hạn mỗi lượt người dùng: `spring.ai.tools.limits.max-calls-per-tool-default` mặc định 40, `max-total-tool-calls` mặc định 150.
- `@Tool(returnDirect = true)` trả thẳng kết quả cho người gọi, không qua model.

### Hệ quả thiết kế

Vì model chỉ đề xuất, mọi kiểm soát nằm trong code tool: xác thực theo người dùng, kiểm tham số như input từ Internet, idempotency cho tool có tác dụng phụ, audit.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc: description của tool quyết định model chọn tool nào; ghi rõ tool làm gì và không làm gì.
- Nối tiếp: "Khi nào không cần agent?" → quy trình cố định: LLM chỉ trích `{orderId, newAddress}`, phần còn lại là code.
- MCP chuẩn hoá cách phơi tool cho nhiều client, nhưng không đổi quy tắc quyền và idempotency.
