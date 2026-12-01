---
title: "Chain of Responsibility là gì? Servlet Filter và Spring Security filter chain dùng nó thế nào?"
level: mid
access: free
order: 540
subtopic: behavioral-patterns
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
---

## Trả lời ngắn

**Chain of Responsibility**: request đi qua **một chuỗi handler**, mỗi handler **tự xử lý hoặc chuyển cho handler kế**. Người gửi không biết ai sẽ xử lý; thêm bước = **thêm handler vào chuỗi**, không sửa handler khác.

```mermaid
flowchart TD
  R["HTTP request"] --> L["LoggingFilter"]
  L -->|"chain.doFilter"| A["Auth filter"]
  A -->|"token sai: trả 401,<br/>không chuyển tiếp"| X["Dừng chuỗi"]
  A -->|"chain.doFilter"| D["DispatcherServlet"]
  D --> C["Controller"]
```

**3 ý phải nói:**

1. Mỗi handler **xử lý hoặc chuyển tiếp**; dừng chuỗi là **quyết định có chủ ý** (401, 429).
2. Ví dụ thật: **Servlet Filter chain**, **Spring Security `SecurityFilterChain`**, `HandlerInterceptor`, chuỗi rule validate / giảm giá.
3. Bẫy: **thứ tự quan trọng**, **quên `chain.doFilter`** làm request bị nuốt im lặng.

## 1. Code một chuỗi trông thế nào?

```java
public class RateLimitFilter extends OncePerRequestFilter {
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                                    FilterChain chain) throws IOException, ServletException {
        if (!limiter.tryAcquire(clientIp(req))) { res.setStatus(429); return; }   // dừng có chủ ý
        chain.doFilter(req, res);                                                  // chuyển tiếp
    }
}
```

Có hai biến thể: GoF gốc (**một** handler nhận xử lý rồi dừng) và kiểu **pipeline** (mọi handler đều làm một phần rồi chuyển tiếp, như filter).

## 2. Spring dùng nó ở đâu?

- **Servlet Filter**: container giữ `FilterChain`, thứ tự theo `@Order` / `FilterRegistrationBean.setOrder`.
- **Spring Security**: `DelegatingFilterProxy` → `FilterChainProxy` → một `SecurityFilterChain` khớp URL, bên trong hơn chục filter có thứ tự cố định.
- **`HandlerInterceptor`**: `preHandle` trả `false` là dừng. So sánh với filter ở [Servlet filter và HandlerInterceptor](/interview/spring-boot/servlet-filter-vs-handlerinterceptor/).
- **Nghiệp vụ**: `List<DiscountRule>` inject theo `@Order`, mỗi rule áp hoặc bỏ qua.

## 3. Những lỗi hay gặp?

| Lỗi | Hậu quả |
|---|---|
| Sai thứ tự (log sau auth, CORS sau auth) | request bị chặn trước khi log; preflight bị 401 |
| Quên `chain.doFilter` | request bị nuốt, thường trả 200 body rỗng |
| Không handler nào nhận (GoF gốc) | request rơi mất, không lỗi; cần handler mặc định cuối chuỗi |
| Filter `@Component` vừa tự đăng ký vừa thêm vào Security | chạy hai lần |

## Câu hỏi nối tiếp

- **Khác Decorator ở đâu?** Cấu trúc gần giống (bọc lẫn nhau); Decorator luôn gọi tiếp và thêm hành vi, Chain được phép dừng.
- **Code sau `chain.doFilter` chạy khi nào?** Sau khi phần còn lại của chuỗi xong: chỗ để đo thời gian, ghi log response.
- **Debug thứ tự Security filter?** Bật `logging.level.org.springframework.security=TRACE` để thấy từng filter chạy.
- **Bẫy:** "Ném exception trong filter sẽ tới `@ControllerAdvice`." Filter chạy trước `DispatcherServlet` nên không tới.
