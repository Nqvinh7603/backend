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

A request goes through a chain of handlers. Each one either handles it and stops, or passes it to the next. To add a step you add a handler and leave the existing ones alone.

```mermaid
flowchart TD
  R["HTTP request"] --> L["LoggingFilter"]
  L -->|"chain.doFilter"| A["Auth filter"]
  A -->|"bad token: return 401,<br/>don't pass on"| X["Chain stops"]
  A -->|"chain.doFilter"| D["DispatcherServlet"]
  D --> C["Controller"]
```

**3 points to say:**

1. Each handler may stop or pass the request on.
2. Servlet Filters and Spring Security both work this way.
3. Forget `chain.doFilter` and the request stops with no error.

## 1. A rate-limit filter returns 429 and stops the chain

When an IP goes over its limit, `tryAcquire` returns `false`. The filter sets status 429 and returns, so the controller never runs. An IP within its limit reaches the last line, where `chain.doFilter` calls the next filter.

```java
protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                                FilterChain chain) throws IOException, ServletException {
    if (!limiter.tryAcquire(clientIp(req))) { res.setStatus(429); return; } // stop on purpose
    chain.doFilter(req, res);                                              // pass on
}
```

Code placed after `chain.doFilter` runs once the rest of the chain has finished, which makes it a good spot to time requests.

## 2. Filter order in Spring Boot and Spring Security

Spring Boot orders filter beans by `@Order`. Spring Security groups its own filters into a `SecurityFilterChain` with a fixed order, and you insert yours with `addFilterBefore` or `addFilterAfter`. `HandlerInterceptor` follows the same idea: when `preHandle` returns `false`, the request stops.

Business code can do this too, for example by injecting a `List<DiscountRule>` sorted by `@Order`.

## 3. Filter misconfigurations and their symptoms

| Mistake | Symptom |
|---|---|
| CORS placed after auth | preflight gets 401 |
| Forgetting `chain.doFilter` | controller never runs, often 200 with an empty body |
| A `Filter` that is a `@Component` and also added to Security | runs twice; a `OncePerRequestFilter` runs once |

## Follow-up questions

- **How is it different from Decorator?** A Decorator normally always calls the object it wraps and adds behaviour. A handler in a chain is allowed to stop.
- **How do you turn off the duplicate registration?** Declare a `FilterRegistrationBean` for that filter and call `setEnabled(false)`.
- **Trap:** An exception thrown in a filter doesn't reach `@ControllerAdvice`, because filters sit outside `DispatcherServlet`. To return a JSON error, write the response in the filter itself.
