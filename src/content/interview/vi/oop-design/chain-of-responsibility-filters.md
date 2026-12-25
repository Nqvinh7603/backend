---
title: "Chain of Responsibility là gì? Servlet Filter và Spring Security filter chain dùng nó thế nào?"
level: mid
access: pro
order: 540
subtopic: behavioral-patterns
tier: extended
tags: [chain-of-responsibility, behavioral-pattern, servlet-filter, spring-security]
posts: []
related: [servlet-filter-vs-handlerinterceptor, strategy-pattern-spring]
quiz:
  question: "Một `OncePerRequestFilter` tự viết ghi log rồi return, quên gọi `chain.doFilter(req, res)`. Client nhận gì?"
  options:
    - "Response rỗng: controller không bao giờ chạy, request dừng ở filter đó"
    - "Spring tự gọi filter kế tiếp sau khi `doFilterInternal` return"
    - "Lỗi 500 vì Servlet container phát hiện chain bị đứt"
    - "Request vẫn tới controller nhưng các filter phía sau bị bỏ qua"
  answer: 0
  why: "Mỗi handler tự quyết có chuyển tiếp hay không; không gọi `doFilter` nghĩa là chặn. Container không báo lỗi, thường trả 200 body rỗng, nên bug này rất khó thấy."
  wrong:
    - "Spring không tự gọi tiếp: filter phải tự gọi `chain.doFilter`, không gọi thì chuỗi dừng ở đó."
    - "Container không coi đó là lỗi; filter return bình thường thì response thường là 200 với body rỗng."
    - "Controller nằm ở cuối chuỗi, sau mọi filter. Chuỗi dừng thì cả filter phía sau lẫn controller đều không chạy."
---

## Trả lời ngắn

**Chain of Responsibility**: request đi qua **một chuỗi handler**, mỗi handler **tự xử lý hoặc chuyển cho handler kế**. Thêm bước chỉ cần **thêm handler**, không sửa handler khác.

```mermaid
flowchart TD
  R["HTTP request"] --> L["LoggingFilter"]
  L -->|"chain.doFilter"| A["Auth filter"]
  A -->|"token sai: trả 401,<br/>không chuyển tiếp"| X["Dừng chuỗi"]
  A -->|"chain.doFilter"| D["DispatcherServlet"]
  D --> C["Controller"]
```

**3 ý phải nói:**

1. Mỗi handler xử lý hoặc chuyển tiếp.
2. Servlet Filter, Spring Security dùng đúng kiểu này.
3. Quên `chain.doFilter` là request bị nuốt im lặng.

## 1. Chạy ra sao?

Giống xin chữ ký: hồ sơ qua tổ trưởng, trưởng phòng, giám đốc; ai cũng có thể ký tiếp hoặc trả về.

```java
protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                                FilterChain chain) throws IOException, ServletException {
    if (!limiter.tryAcquire(clientIp(req))) { res.setStatus(429); return; } // dừng có chủ ý
    chain.doFilter(req, res);                                              // chuyển tiếp
}
```

## 2. Spring dùng nó ở đâu?

- **Servlet Filter**: thứ tự theo `@Order`.
- **Spring Security**: một `SecurityFilterChain` gồm nhiều filter thứ tự cố định.
- **`HandlerInterceptor`**: `preHandle` trả `false` là dừng.
- **Nghiệp vụ**: `List<DiscountRule>` theo `@Order`, mỗi rule áp hoặc bỏ qua.

## 3. Những lỗi hay gặp?

| Lỗi | Hậu quả |
|---|---|
| Sai thứ tự (CORS sau auth) | preflight bị 401 |
| Quên `chain.doFilter` | controller không chạy, thường trả 200 body rỗng |
| Filter `@Component` lại thêm vào Security | chạy hai lần |

## Câu hỏi nối tiếp

- **Khác Decorator ở đâu?** Decorator luôn gọi tiếp và thêm hành vi; Chain được phép dừng.
- **Code sau `chain.doFilter` chạy khi nào?** Sau khi phần còn lại xong: chỗ để đo thời gian, log response.
- **Bẫy:** "Ném exception trong filter sẽ tới `@ControllerAdvice`." Filter chạy trước `DispatcherServlet` nên không tới.
