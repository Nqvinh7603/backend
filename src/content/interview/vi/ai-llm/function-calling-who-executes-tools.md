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

Model chỉ trả về đề xuất gồm tên tool và tham số. Code của bạn quyết định có chạy không, chạy, rồi gửi kết quả lại cho model.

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
2. Model chọn tool dựa vào mô tả tool.
3. Kiểm quyền và tham số trong code tool.

## 1. Model trả về `tool_calls`, ứng dụng gọi API

Người dùng hỏi "Hà Nội hôm nay thế nào?". Ứng dụng gửi câu đó cho model, kèm danh sách tool: tên, mô tả, schema tham số. Model trả lại một mục `tool_calls` ghi `getWeather` với `city` là `Hanoi`, rồi dừng.

Tới đây chưa có lời gọi thời tiết nào. Ứng dụng đọc mục đó, tự gọi API, gửi kết quả vào hội thoại và hỏi model lần nữa. Lần này model viết câu trả lời, hoặc xin gọi thêm tool khác.

## 2. Spring AI chạy vòng lặp gọi tool

```java
class WeatherTools {
    @Tool(description = "Thời tiết hiện tại của một thành phố")
    String getWeather(String city) { return weatherApi.current(city); }
}
chatClient.prompt("Hà Nội hôm nay thế nào?").tools(new WeatherTools()).call().content();
```

Nhìn code thì tưởng model gọi `getWeather`. Thật ra Spring AI nhận đề xuất rồi gọi method Java đó ngay trong tiến trình của bạn, bằng mạng và credential của bạn.

## 3. Kiểm quyền và tham số trong code tool

Model có thể đề xuất bất cứ gì, nhất là khi trong hội thoại có đoạn văn bản cài lệnh (prompt injection). Code tool phải kiểm quyền và tham số như một endpoint công khai. Tool có ghi dữ liệu thì thêm chống gọi trùng và audit.

## Câu hỏi nối tiếp

- **Agent khác gì chỗ này?** Vẫn vòng lặp trên, model tự quyết từng bước cho tới khi xong việc.
- **Mô tả tool nên viết gì?** Khi nào dùng, từng tham số nghĩa là gì, giới hạn ra sao.
- **Có tool nào provider tự chạy không?** Có, như web search hay code execution do họ host. Tên trường cũng tuỳ hãng: OpenAI dùng `tool_calls`, Anthropic dùng khối `tool_use`.
- **Bẫy:** Nói model tự gọi API thời tiết. Hiểu vậy thì dễ quên kiểm quyền, vì tưởng phía model đã lo.
