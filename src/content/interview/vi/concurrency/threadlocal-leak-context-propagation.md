---
title: "ThreadLocal gây rò rỉ trong thread pool thế nào? Vì sao log async mất trace id?"
level: senior
access: max
order: 360
subtopic: thread-pools
tier: extended
tags: [threadlocal, mdc, thread-pool]
posts: [executorservice-va-virtual-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [spring-async-pitfalls, java-virtual-threads, executorservice-thread-pool-basics]
quiz:
  question: "Filter đặt user vào `ThreadLocal` ở đầu request nhưng không `remove()`. Server dùng thread pool. Rủi ro lớn nhất là gì?"
  options:
    - "Không sao: `ThreadLocal` tự xoá khi request kết thúc"
    - "Chỉ rò một ít bộ nhớ, dữ liệu không lộ sang request khác"
    - "Request chậm hơn vì `ThreadLocal` khoá thread đang dùng"
    - "Request sau trên cùng thread có thể thấy user của request trước"
  answer: 3
  why: "Thread trong pool sống lâu và được dùng lại, nên giá trị `ThreadLocal` còn đó cho request kế tiếp: lộ dữ liệu và rò bộ nhớ. Luôn `remove()` trong `finally`."
  wrong:
    - "`ThreadLocal` không biết request là gì. Giá trị sống theo thread, mà thread trong pool thì không kết thúc."
    - "Rò bộ nhớ là phần nhẹ. Giá trị cũ còn trên thread nên `get()` ở request sau trả về user của request trước."
    - "`ThreadLocal` chỉ là một ô dữ liệu riêng của mỗi thread, không có lock nào nên không làm chậm request."
---

## Trả lời ngắn

Thread trong pool **sống rất lâu**, nên `ThreadLocal` không `remove()` sẽ **ở lại** cho request sau: rò bộ nhớ và **lộ dữ liệu**. Ngược lại, context như trace id **không tự sang thread khác**.

```mermaid
flowchart TD
  R1["Request A đặt user"] --> T["Thread pool sống lâu"]
  T -->|"quên remove"| R2["Request B thấy user A"]
  M["MDC trên thread request"] -->|"submit sang executor"| E["Thread worker: MDC trống"]
  E -->|"TaskDecorator chụp, đặt lại"| OK["Log có trace id"]
```

**3 ý phải nói:**

1. `remove()` trong `finally`.
2. Chụp context lúc submit, đặt lại trên worker.
3. Java 25: `ScopedValue` cho context immutable.

## 1. Vì sao `ThreadLocal` rò trong pool?

Giống tủ đồ khách sạn: khách cũ quên lấy đồ ra, khách mới nhận phòng lại thấy đồ của người trước.

```java
try {
    CURRENT_USER.set(user);
    chain.doFilter(req, res);
} finally {
    CURRENT_USER.remove();   // không có dòng này: request sau thấy user cũ
}
```

## 2. Vì sao log async mất trace id?

MDC và `SecurityContext` nằm trong `ThreadLocal` của thread request. Task chạy trên executor là thread khác, nên không có chúng.

- Spring: `TaskDecorator` chụp MDC lúc submit rồi đặt lại trên worker.
- Micrometer Context Propagation tự làm việc này cho nhiều thư viện.

## 3. Virtual thread thay đổi gì?

Mỗi task một thread mới nên ít rò kiểu "khách cũ", nhưng hàng nghìn thread thì `ThreadLocal` lớn tốn bộ nhớ. `ScopedValue` (Java 25) gắn giá trị theo phạm vi, tự hết khi ra khỏi phạm vi.

## Câu hỏi nối tiếp

- **`InheritableThreadLocal` có giải quyết được không?** Chỉ copy lúc tạo thread; pool dùng lại thread nên không đúng.
- **Rò bộ nhớ ở redeploy?** Giá trị giữ class của ứng dụng cũ, classloader không được dọn.
- **Bẫy:** "Request kết thúc thì `ThreadLocal` tự xoá." Thread trong pool không chết, giá trị vẫn còn.
