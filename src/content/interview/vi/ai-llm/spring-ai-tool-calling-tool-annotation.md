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

Gắn `@Tool` lên method Java rồi đưa object vào `ChatClient` bằng `.tools(...)`. Model chỉ yêu cầu gọi tool; app chạy method và gửi kết quả lại.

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

## 1. Khai báo tool bằng `@Tool` và luồng gọi

Model không có đồng hồ nên câu "Mai là thứ mấy?" nó chỉ đoán được. Đưa cho nó một method biết giờ:

```java
class DateTimeTools {
    @Tool(description = "Get the current date and time in Vietnam")
    String getCurrentDateTime() {
        return LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).toString();
    }
}

String answer = chatClient.prompt("What day is tomorrow?")
    .tools(new DateTimeTools())
    .call()
    .content();
```

Một lần `.call()` này thường gọi model hai lượt:

1. App gửi câu hỏi kèm định nghĩa tool.
2. Model yêu cầu gọi `getCurrentDateTime`.
3. Spring AI chạy method, gửi ngày giờ lại cho model.
4. Model tính ra ngày mai và trả lời.

Model cần thêm tool thì vòng này lặp tiếp, `ChatClient` lo hết.

## 2. Model chọn tool nhờ phần mô tả

Nó không đọc được thân method, chỉ thấy tên, `description` và tham số. Hai tool `getOrder` và `findOrder` mà không có mô tả thì model dễ chọn nhầm. Hãy ghi rõ tool trả về gì, và mô tả tham số bằng `@ToolParam`.

## 3. `.tools(...)` cộng thêm vào `.defaultTools(...)`

Client có sẵn tool đơn hàng, một lời gọi thêm tool thời tiết thì model thấy cả hai. Vì thế đừng để tool hoàn tiền ở mặc định, chỉ đưa nó vào đúng lời gọi cần tới.

## Câu hỏi nối tiếp

- **`returnDirect` là gì?** Kết quả tool được trả thẳng cho người gọi, không đưa lại cho model.
- **Tham số tuỳ chọn khai báo thế nào?** `@ToolParam(required = false)`; mặc định mọi tham số là bắt buộc.
- **Bẫy:** Tin luôn tham số model gửi. Người dùng có thể dụ model gửi mã đơn của người khác, nên method phải tự kiểm quyền như với một request thường.
