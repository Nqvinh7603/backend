---
title: "Tool calling trong Spring AI viết thế nào? @Tool hoạt động ra sao?"
level: mid
access: pro
order: 840
subtopic: spring-ai
tags: [spring-ai, tool-calling, agent]
posts: [goi-tool-va-agent-trong-backend]
related: [function-calling-who-executes-tools, agent-tool-authorization-least-privilege, agent-tool-idempotency-double-refund]
quiz:
  question: "Một `ChatClient` có `.defaultTools(new OrderTools())`. Một lời gọi thêm `.tools(new WeatherTools())`. Model thấy những tool nào ở lời gọi đó?"
  options:
    - "Chỉ `WeatherTools`: `.tools(...)` thay thế tool mặc định"
    - "Cả `OrderTools` và `WeatherTools`"
    - "Chỉ `OrderTools`: tool mặc định luôn được ưu tiên"
    - "Không tool nào, vì hai cách khai báo xung đột"
  answer: 1
  why: "`.tools(...)` ở từng lời gọi được cộng thêm vào tool mặc định chứ không thay thế. Danh sách gửi cho model là hợp của `.defaultTools(...)` và `.tools(...)`."
  wrong:
    - "`.tools(...)` cộng thêm vào tool mặc định, không thay thế."
    - "Tool của lời gọi không bị bỏ; nó được gộp chung với tool mặc định."
    - "Hai cách khai báo được thiết kế để dùng cùng nhau, không xung đột."
---

## Trả lời ngắn

Gắn `@Tool` lên method Java rồi đưa object vào `ChatClient` bằng `.tools(...)`. Model chỉ **yêu cầu** gọi tool; app của bạn chạy method và gửi kết quả lại.

| API | Việc |
|---|---|
| `@Tool(description = ...)` | Khai báo một tool |
| `@ToolParam` | Mô tả một tham số |
| `.tools(obj)` | Tool cho một lời gọi |
| `.defaultTools(obj)` | Tool cho mọi lời gọi |

**3 ý phải nói:**

1. Model yêu cầu, app thực thi.
2. `description` giúp model chọn đúng tool.
3. Tool nguy hiểm: kiểm quyền trong app.

## 1. Code trông thế nào?

```java
class DateTimeTools {
    @Tool(description = "Get the current date and time in the user's timezone")
    String getCurrentDateTime() {
        return LocalDateTime.now().toString();
    }
}

String answer = chatClient.prompt("What day is tomorrow?")
    .tools(new DateTimeTools())
    .call()
    .content();
```

## 2. Vòng lặp tool chạy thế nào?

1. App gửi prompt kèm định nghĩa các tool.
2. Model trả về yêu cầu gọi tool, kèm tham số.
3. Spring AI chạy method và gửi kết quả lại cho model.
4. Lặp lại cho tới khi model trả lời mà không gọi tool nữa.

Với `ChatClient`, Spring AI tự chạy cả vòng này.

## 3. Vì sao `description` quan trọng?

Model chỉ đọc tên và mô tả để quyết định gọi tool nào. Thiếu mô tả thì chỉ còn tên method, hiếm khi đủ rõ.

## Câu hỏi nối tiếp

- **`returnDirect` là gì?** Kết quả tool được trả thẳng cho người gọi, không đưa lại cho model.
- **Tham số tuỳ chọn khai báo thế nào?** `@ToolParam(required = false)`; mặc định mọi tham số là bắt buộc.
- **Bẫy:** "Model tự gọi API của bạn." Model không chạm được hệ thống; app chạy tool nên app phải kiểm quyền và tham số.
