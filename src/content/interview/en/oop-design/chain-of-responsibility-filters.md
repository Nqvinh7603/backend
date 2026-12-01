---
title: "What is Chain of Responsibility? How do Servlet Filters and the Spring Security filter chain use it?"
level: mid
access: free
order: 540
subtopic: behavioral-patterns
tags: [chain-of-responsibility, behavioral-pattern, servlet-filter, spring-security]
posts: []
related: [servlet-filter-vs-handlerinterceptor, strategy-pattern-spring]
quiz:
  question: "A custom `OncePerRequestFilter` logs and returns, forgetting to call `chain.doFilter(req, res)`. What does the client get?"
  options:
    - "An empty response: the controller never runs, the request stops at that filter"
    - "Spring calls the next filter itself after `doFilterInternal` returns"
    - "A 500 error because the Servlet container detects the broken chain"
    - "The request still reaches the controller but later filters are skipped"
  answer: 0
  why: "Each handler decides whether to pass the request on; not calling `doFilter` means blocking it. The container raises no error and usually returns 200 with an empty body, so this bug is hard to spot."
---

## Short answer

**Chain of Responsibility**: a request goes through **a chain of handlers**, and each handler **either handles it or passes it to the next**. The sender doesn't know who will handle it; adding a step = **adding a handler to the chain**, without touching the others.

```mermaid
flowchart TD
  R["HTTP request"] --> L["LoggingFilter"]
  L -->|"chain.doFilter"| A["Auth filter"]
  A -->|"bad token: return 401,<br/>don't pass on"| X["Chain stops"]
  A -->|"chain.doFilter"| D["DispatcherServlet"]
  D --> C["Controller"]
```

**3 points to say:**

1. Each handler **handles or passes on**; stopping the chain is a **deliberate decision** (401, 429).
2. Real examples: the **Servlet Filter chain**, **Spring Security `SecurityFilterChain`**, `HandlerInterceptor`, validation / discount rule chains.
3. Traps: **order matters**, and **forgetting `chain.doFilter`** silently swallows the request.

## 1. What does a chain look like in code?

```java
public class RateLimitFilter extends OncePerRequestFilter {
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                                    FilterChain chain) throws IOException, ServletException {
        if (!limiter.tryAcquire(clientIp(req))) { res.setStatus(429); return; }   // deliberate stop
        chain.doFilter(req, res);                                                  // pass on
    }
}
```

There are two variants: the original GoF (**one** handler takes the request and stops) and the **pipeline** style (every handler does part of the work and passes on, like filters).

## 2. Where does Spring use it?

- **Servlet Filter**: the container holds the `FilterChain`; order comes from `@Order` / `FilterRegistrationBean.setOrder`.
- **Spring Security**: `DelegatingFilterProxy` → `FilterChainProxy` → one `SecurityFilterChain` matching the URL, containing more than a dozen filters in a fixed order.
- **`HandlerInterceptor`**: `preHandle` returning `false` stops it. Compared with filters in [Servlet filter vs HandlerInterceptor](/en/interview/spring-boot/servlet-filter-vs-handlerinterceptor/).
- **Business logic**: a `List<DiscountRule>` injected in `@Order`, each rule applies or skips.

## 3. What are the common mistakes?

| Mistake | Consequence |
|---|---|
| Wrong order (logging after auth, CORS after auth) | requests blocked before being logged; preflight gets 401 |
| Forgetting `chain.doFilter` | request swallowed, usually 200 with an empty body |
| No handler accepts it (original GoF) | request silently dropped; add a default handler at the end |
| A `@Component` filter both auto-registered and added to Security | runs twice |

## Follow-up questions

- **How does it differ from Decorator?** Similar structure (wrapping each other); a Decorator always calls on and adds behavior, a Chain is allowed to stop.
- **When does code after `chain.doFilter` run?** After the rest of the chain finishes: the place to measure time or log the response.
- **How do you debug Security filter order?** Set `logging.level.org.springframework.security=TRACE` to see each filter run.
- **Trap:** "An exception thrown in a filter reaches `@ControllerAdvice`." Filters run before `DispatcherServlet`, so it doesn't.
