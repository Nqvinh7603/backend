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
  wrong:
    - "Model chỉ sinh ra văn bản: tên tool và tham số. Nó không có kết nối mạng để tự gọi API."
    - "Với function do bạn định nghĩa, provider chỉ chuyển đề xuất của model về; nó không biết endpoint hay credential của API đó."
    - "Trả `tool_calls` nghĩa là model đang xin dữ liệu thật thay vì tự đoán; nó chờ ứng dụng gửi kết quả rồi mới trả lời."
---

## Trả lời ngắn

Model **không chạy gì cả**: nó chỉ trả về **đề xuất gọi tool** (tên + tham số). **Ứng dụng** quyết định có chạy, chạy, rồi gửi kết quả lại.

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

1. Ứng dụng mới là bên gọi API.
2. Mô tả tool quyết định model chọn gì.
3. Quyền, kiểm tham số nằm trong code tool.

## 1. Vòng lặp chạy thế nào?

Giống sếp viết ghi chú "gọi điện cho nhà cung cấp hỏi giá": sếp không tự gọi, thư ký (ứng dụng) gọi rồi báo lại kết quả.

- Ứng dụng gửi câu hỏi + danh sách tool (tên, mô tả, schema tham số).
- Model trả `tool_calls`: `getWeather(city=Hanoi)`.
- Ứng dụng chạy tool, gửi kết quả lại; model trả lời hoặc đề xuất tool tiếp.

## 2. Trong Spring AI viết ra sao?

```java
class WeatherTools {
    @Tool(description = "Thời tiết hiện tại của một thành phố")
    String getWeather(String city) { return weatherApi.current(city); }
}
chatClient.prompt("Hà Nội hôm nay thế nào?").tools(new WeatherTools()).call().content();
```

## 3. Vì sao điều này quan trọng khi thiết kế?

Vì model có thể đề xuất bất cứ gì, kể cả do bị prompt injection. Kiểm quyền, kiểm tham số, idempotency và audit phải ở trong code tool.

## Câu hỏi nối tiếp

- **Agent là gì?** Chính vòng lặp này, model tự quyết nhiều bước liên tiếp.
- **Mô tả tool viết thế nào?** Rõ khi nào dùng, tham số nghĩa là gì, giới hạn ra sao.
- **Provider không chạy tool nào sao?** Có tool do provider host (web search, code execution) chạy phía provider; tool bạn tự định nghĩa thì luôn do code của bạn chạy. Tên trường cũng khác nhau: OpenAI `tool_calls`, Anthropic khối `tool_use`.
- **Bẫy:** "Model tự gọi API thời tiết." Model chỉ đề xuất; ứng dụng mới gọi.
