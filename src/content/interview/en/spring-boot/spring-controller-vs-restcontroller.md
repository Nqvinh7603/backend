---
title: "How do @Controller and @RestController differ? What are redirect, forward and Post/Redirect/Get?"
level: junior
access: free
order: 310
subtopic: web-mvc
tags: [spring-mvc, controller, redirect]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-mvc-dispatcherservlet-request-flow, servlet-filter-vs-handlerinterceptor]
quiz:
  question: "The app uses Thymeleaf. A method in a `@Controller` (no `@ResponseBody`) returns the string `orders`. What does the client get?"
  options:
    - "A body with the text orders as `text/plain`"
    - "A JSON body holding the value orders"
    - "An HTML page rendered from the view named `orders`"
    - "A 500 error because a `@Controller` cannot return `String`"
  answer: 2
  why: "In a `@Controller`, the returned string is a view name that the view resolver renders. Writing it straight to the body needs `@ResponseBody`, which is what `@RestController` adds."
---

## Short answer

**`@RestController` = `@Controller` + `@ResponseBody`**: the return value is written straight into the body (JSON); with `@Controller`, the returned string is a **view name**. **Post/Redirect/Get** means redirecting to a GET after a POST, so F5 doesn't resubmit the form.

```mermaid
flowchart TD
  C["@Controller"] -->|"returns a string"| V["View name, render template"]
  R["@RestController"] -->|"@ResponseBody"| J["JSON written to body"]
  P["POST form"] -->|"redirect: 302"| G["GET result page<br/>F5 only re-GETs"]
```

**3 points to say:**

1. **`@RestController`** returns data; **`@Controller`** returns a view name (Thymeleaf, JSP).
2. **`redirect:`**: 2 requests, URL changes; **`forward:`**: 1 internal request, URL stays.
3. **PRG** stops form resubmission on F5; a REST API returns **`201 Created` + `Location`**, not a redirect.

## 1. Where do the two annotations differ?

- **`@Controller`**: `return "orders/list"` → the `ViewResolver` finds the template and renders HTML.
- **`@RestController`**: `return orderDto` → an `HttpMessageConverter` turns the object into JSON.
- To control status and headers, return a **`ResponseEntity`**.

## 2. How does redirect differ from forward?

| Criterion | `redirect:/orders/42` | `forward:/orders/42` |
|---|---|---|
| Requests | 2 (the browser calls again) | 1 |
| Browser URL | Changes | Stays |
| Request data | Lost; use flash attributes | Kept |
| Other domains | Allowed | No |

## 3. How do you write PRG?

```java
@PostMapping("/orders")
String create(@Valid OrderForm form, BindingResult br, RedirectAttributes ra) {
    if (br.hasErrors()) return "orders/new";        // re-render the form, no redirect
    Long id = orderService.create(form);
    ra.addFlashAttribute("msg", "Order placed");
    return "redirect:/orders/" + id;                // F5 only resends a GET
}
```

Without PRG, pressing F5 on the result page resends the POST and can **create a duplicate order**. PRG lowers the risk in the UI; real duplicate protection still needs an idempotency key or a unique constraint.

## 4. One app with both web pages and an API: how do you organize it?

- Split by prefix: `/api/**` uses `@RestController`, the rest `@Controller`; they share the service layer.
- Two `@ControllerAdvice`s (scoped by `basePackages`/`annotations`): one returns error pages, one returns JSON.
- Two `SecurityFilterChain`s: session + CSRF for the web, stateless JWT for the API.

## Follow-up questions

- **How long does a flash attribute live?** Stored briefly in the session, removed after the next request.
- **What does a REST API return after creating something?** `201 Created` with a `Location` header.
- **Is PRG enough to stop duplicates?** No: a double click or a network retry still sends two POSTs; you need server-side idempotency.
- **One method in a `@Controller` needs to return JSON?** Put `@ResponseBody` on that method only; the other methods still return view names.
- **Trap:** "redirect and forward only differ in the URL." They also differ in request count, data lifetime and browser history.
