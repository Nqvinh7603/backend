---
title: "How do @Controller and @RestController differ? What are redirect, forward and Post/Redirect/Get?"
level: junior
access: free
order: 140
tags: [spring-mvc, controller, redirect]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-mvc-dispatcherservlet-request-flow, servlet-filter-vs-handlerinterceptor]
---

## Short answer

`@RestController` = `@Controller` + `@ResponseBody`: the return value is written straight into the body by an `HttpMessageConverter` (usually JSON). With `@Controller`, a returned string is a view name that a `ViewResolver` renders as a template (Thymeleaf, JSP). `redirect:` returns a 302 so the browser sends a new request to another URL; `forward:` hands processing over internally on the server and the URL stays the same. Post/Redirect/Get means redirecting to a GET page after a successful form POST, so pressing F5 doesn't resubmit the form.

## Deep dive

| | `redirect:/orders/42` | `forward:/orders/42` |
|---|---|---|
| Requests | 2 (browser calls again) | 1 |
| Browser URL | Changes | Unchanged |
| Request data | Lost, use `RedirectAttributes`/flash attributes | Preserved |
| Can leave the domain | Yes | No |

```java
@PostMapping("/orders")
String create(@Valid OrderForm form, BindingResult br, RedirectAttributes ra) {
    if (br.hasErrors()) return "orders/new";          // re-render the form, no redirect
    Long id = orderService.create(form);
    ra.addFlashAttribute("msg", "Order placed");
    return "redirect:/orders/" + id;                  // PRG
}
```

Without PRG, refreshing the result page makes the browser resend the POST and may create a duplicate order. PRG lowers the risk in the UI, but real duplicate protection still needs an idempotency key or a unique constraint on the server.

When one application serves both SSR pages and a REST API for mobile: split by prefix (`/api/**` with `@RestController`, the rest with `@Controller`), share the service layer, use two `@ControllerAdvice`s (one renders error pages, one returns JSON, scoped via `basePackages`/`annotations`), and two `SecurityFilterChain`s: session + CSRF for web, stateless JWT for the API.

## Tips & follow-ups

- Follow-up: use `ResponseEntity` when you need control over status code and headers.
- A REST API returns `201 Created` with a `Location` header instead of redirecting.
- Scoring point: flash attributes are stored briefly in the session and removed after the next request.
- **Common misconception:** "redirect and forward only differ in the URL". They also differ in request count, data lifetime and browser history.
