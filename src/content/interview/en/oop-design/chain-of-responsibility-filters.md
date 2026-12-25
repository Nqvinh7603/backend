---
title: "What is Chain of Responsibility? How do Servlet Filters and the Spring Security filter chain use it?"
level: mid
access: pro
order: 540
subtopic: behavioral-patterns
tier: extended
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
  wrong:
    - "Spring does not continue for you: the filter must call `chain.doFilter` itself, or the chain stops there."
    - "The container sees no error; a filter that returns normally usually yields a 200 with an empty body."
    - "The controller sits at the end of the chain, after every filter. When the chain stops, neither later filters nor the controller run."
---

## Short answer

**Chain of Responsibility**: a request goes through **a chain of handlers**; each one **handles it or passes it to the next**. Adding a step only needs **a new handler**, no change to the others.

```mermaid
flowchart TD
  R["HTTP request"] --> L["LoggingFilter"]
  L -->|"chain.doFilter"| A["Auth filter"]
  A -->|"bad token: return 401,<br/>don't pass on"| X["Chain stops"]
  A -->|"chain.doFilter"| D["DispatcherServlet"]
  D --> C["Controller"]
```

**3 points to say:**

1. Each handler handles or passes on.
2. Servlet Filters and Spring Security work exactly this way.
3. Forgetting `chain.doFilter` silently swallows the request.

## 1. How does it run?

Like collecting signatures: the file goes to the team lead, the manager, the director; each can sign and pass it on, or send it back.

```java
protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                                FilterChain chain) throws IOException, ServletException {
    if (!limiter.tryAcquire(clientIp(req))) { res.setStatus(429); return; } // stop on purpose
    chain.doFilter(req, res);                                              // pass on
}
```

## 2. Where does Spring use it?

- **Servlet Filters**: ordered by `@Order`.
- **Spring Security**: a `SecurityFilterChain` of many filters in a fixed order.
- **`HandlerInterceptor`**: `preHandle` returning `false` stops the request.
- **Business rules**: a `List<DiscountRule>` ordered by `@Order`, each applies or skips.

## 3. Common mistakes?

| Mistake | Result |
|---|---|
| Wrong order (CORS after auth) | preflight gets 401 |
| Forgetting `chain.doFilter` | controller never runs, often 200 with an empty body |
| A `@Component` filter also added to Security | runs twice |

## Follow-up questions

- **How is it different from Decorator?** A Decorator always calls on and adds behaviour; a Chain may stop.
- **When does code after `chain.doFilter` run?** After the rest of the chain: the place to time requests or log responses.
- **Trap:** "An exception in a filter reaches `@ControllerAdvice`." Filters run before `DispatcherServlet`, so it does not.
