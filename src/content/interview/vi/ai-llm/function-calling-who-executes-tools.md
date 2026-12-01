---
title: "Function calling (tool calling) hoạt động thế nào, và ai thực sự thực thi tool?"
level: junior
access: free
order: 110
subtopic: basics
tags: [tool-calling, function-calling, ai-agent, spring-ai]
posts: [goi-tool-va-agent-trong-backend]
related: [agent-tool-idempotency-double-refund, agent-tool-authorization-least-privilege, where-to-enforce-conventions-for-agents]
quiz:
  question: "Model trả về một `tool_calls` gọi `getWeather(city=Hanoi)`. Ai gọi API thời tiết?"
  options:
    - "Model, vì nó đã quyết định gọi tool và điền đủ tham số"
    - "Code ứng dụng: chạy tool, gửi kết quả lại cho model"
    - "Provider LLM tự gọi API thay ứng dụng ở phía server"
    - "Không ai cả, model tự bịa kết quả thời tiết từ dữ liệu huấn luyện"
  answer: 1
  why: "Model chỉ đề xuất tên tool và tham số; ứng dụng quyết định có chạy không, chạy, rồi gửi kết quả lại. Vì vậy quyền, kiểm tham số và audit phải nằm trong code tool."
---

## Trả lời ngắn

Model **không chạy gì cả**: nó chỉ trả về **đề xuất gọi tool** (tên + tham số). **Code của ứng dụng** quyết định có chạy, chạy, gửi kết quả lại, và lặp tới khi model trả lời xong.

```mermaid
sequenceDiagram
  participant A as Ứng dụng
  participant M as Model
  A->>M: Câu hỏi + định nghĩa tool
  M-->>A: Đề xuất tool_calls
  A->>A: Kiểm quyền, chạy tool
  A->>M: Kết quả tool
  M-->>A: Câu trả lời cuối
```

**3 ý phải nói:**

1. Model chỉ trả **`tool_calls`**; **ứng dụng** mới là bên gọi API. **Agent** là vòng lặp đó với nhiều bước tự quyết.
2. **Mô tả tool** quyết định model chọn tool nào và điền tham số ra sao.
3. **Quyền, kiểm tham số, idempotency, audit** đều nằm trong code tool, không nằm trong prompt.

## 1. Ứng dụng gửi gì cho model?

Danh sách tool, mỗi tool gồm:

- **Tên**: ví dụ `proposeRefund`.
- **Mô tả**: tool làm gì và **không** làm gì. Model dựa vào đây để chọn tool.
- **JSON schema** của tham số.

## 2. Vòng lặp chạy thế nào?

1. Request gồm hội thoại và định nghĩa tool.
2. Model trả `tool_calls`, ví dụ `proposeRefund("ORD-1042", 1500000)`.
3. Ứng dụng **kiểm quyền và tham số**, chạy tool, gửi kết quả về như một message.
4. Model đọc kết quả, gọi tool tiếp hoặc trả lời.

Mỗi lượt gửi lại **toàn bộ hội thoại**, nên số lượt quyết định token và độ trễ.

## 3. Trong Spring AI 2.x viết ra sao?

```java
class OrderTools {
    @Tool(description = "Đề xuất hoàn tiền, KHÔNG tự chuyển tiền")
    Proposal proposeRefund(@ToolParam(description = "Mã đơn") String orderId, long amount) { ... }
}

chatClient.prompt(question).tools(new OrderTools()).call().content();
```

- `ToolCallingAdvisor` tự đăng ký trong `ChatClient` và lo cả vòng lặp; `ToolCallingManager` chạy tool.
- `ToolContext` mang dữ liệu **không gửi cho model**, như `userId`, `tenantId`.
- `@Tool(returnDirect = true)`: trả thẳng kết quả cho người gọi, không qua model.

## 4. Vì sao điều này quan trọng khi thiết kế?

Model chỉ đề xuất, nên **mọi kiểm soát nằm trong code tool**:

- **Xác thực theo người dùng** đang hỏi, không theo những gì model nói.
- **Kiểm tham số** như input đến từ Internet.
- **Idempotency** cho tool có tác dụng phụ (hoàn tiền, gửi mail).
- **Audit** mọi lần gọi.

## Câu hỏi nối tiếp

- **Khi nào không cần agent?** Khi quy trình cố định: LLM chỉ trích `{orderId, newAddress}`, phần còn lại là code thường.
- **Chặn vòng lặp gọi tool vô hạn thế nào?** Spring AI giới hạn mỗi lượt người dùng: `spring.ai.tools.limits.max-calls-per-tool-default` (mặc định 40) và `max-total-tool-calls` (mặc định 150).
- **MCP thay đổi gì?** Chuẩn hoá cách phơi tool cho nhiều client, nhưng không đổi quy tắc quyền và idempotency.
- **Bẫy:** "Model gọi API của mình." Không; model chỉ viết ra lời đề nghị, ứng dụng mới là bên gọi.
