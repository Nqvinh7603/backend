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

Request đi qua một chuỗi handler. Mỗi handler tự xử lý và dừng, hoặc chuyển cho handler kế tiếp. Muốn thêm một bước thì thêm handler.

```mermaid
flowchart TD
  R["HTTP request"] --> L["LoggingFilter"]
  L -->|"chain.doFilter"| A["Auth filter"]
  A -->|"token sai: trả 401,<br/>không chuyển tiếp"| X["Dừng chuỗi"]
  A -->|"chain.doFilter"| D["DispatcherServlet"]
  D --> C["Controller"]
```

**3 ý phải nói:**

1. Mỗi handler được quyền dừng hoặc chuyển tiếp.
2. Servlet Filter và Spring Security đều dùng cách này.
3. Quên `chain.doFilter` thì request dừng mà không báo lỗi.

## 1. Filter giới hạn tần suất trả 429 và dừng chuỗi

Khi một IP gọi quá hạn mức, `tryAcquire` trả `false`. Filter đặt status 429 rồi `return`, nên controller không chạy. IP còn hạn mức thì đi tới dòng cuối, và `chain.doFilter` gọi filter kế tiếp.

```java
protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                                FilterChain chain) throws IOException, ServletException {
    if (!limiter.tryAcquire(clientIp(req))) { res.setStatus(429); return; } // dừng có chủ ý
    chain.doFilter(req, res);                                              // chuyển tiếp
}
```

Code đặt sau `chain.doFilter` chạy khi phần còn lại của chuỗi đã xong, hợp để đo thời gian xử lý.

## 2. Thứ tự filter trong Spring Boot và Spring Security

Spring Boot xếp các filter là bean theo `@Order`. Spring Security gom filter của nó vào `SecurityFilterChain` với thứ tự cố định; filter tự viết được chèn vào bằng `addFilterBefore` hoặc `addFilterAfter`. `HandlerInterceptor` cũng theo kiểu này: `preHandle` trả `false` là request dừng.

Code nghiệp vụ dùng được y như vậy, ví dụ inject một `List<DiscountRule>` đã xếp theo `@Order`.

## 3. Lỗi cấu hình filter và triệu chứng

| Lỗi | Triệu chứng |
|---|---|
| CORS đứng sau auth | preflight bị 401 |
| Quên `chain.doFilter` | controller không chạy, thường trả 200 body rỗng |
| `Filter` vừa là `@Component` vừa thêm vào Security | chạy hai lần; `OncePerRequestFilter` thì chạy một lần |

## Câu hỏi nối tiếp

- **Khác Decorator ở đâu?** Decorator thường luôn gọi object bên trong và thêm hành vi. Handler trong chuỗi được phép dừng.
- **Tắt đăng ký filter trùng thế nào?** Khai báo `FilterRegistrationBean` cho filter đó và gọi `setEnabled(false)`.
- **Bẫy:** Exception ném trong filter không tới `@ControllerAdvice`, vì filter nằm ngoài `DispatcherServlet`. Muốn trả JSON lỗi thì phải ghi response ngay trong filter.
