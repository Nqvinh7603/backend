---
title: "How do @Controller and @RestController differ? What are redirect, forward and Post/Redirect/Get?"
level: junior
access: pro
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
  wrong:
    - "The string goes straight into the body only with `@ResponseBody`. Without it, it is a view name."
    - "Writing JSON to the body also needs `@ResponseBody` or `@RestController`. Here the string is handed to the view resolver."
    - "`String` is a valid and very common return type for a `@Controller`: it is the view name."
---

## Short answer

**`@RestController` = `@Controller` + `@ResponseBody`**: the return value is written straight to the body (JSON). With `@Controller`, a returned string is a **view name** rendered as HTML. **Post/Redirect/Get**: after a POST, redirect to a GET.

```mermaid
flowchart TD
  C["@Controller"] -->|"returns a string"| V["View name, render template"]
  R["@RestController"] -->|"@ResponseBody"| J["JSON written to body"]
  P["POST form"] -->|"redirect: 302"| G["GET result page<br/>F5 only re-GETs"]
```


**3 points to say:**

1. `@RestController` returns data, `@Controller` a view name.
2. Redirect: 2 requests; forward: 1.
3. PRG stops form resubmission on F5.

## 1. Where do the two annotations differ?

Like a restaurant: `@Controller` plates the dish nicely (HTML), `@RestController` packs it for takeaway (JSON).

- **`@Controller`**: `return "orders/list"` → finds a template and renders HTML.
- **`@RestController`**: `return orderDto` → turns the object into JSON.

## 2. Redirect vs forward?

| | `redirect:/orders/42` | `forward:/orders/42` |
|---|---|---|
| Requests | 2 | 1 |
| Browser URL | Changes | Unchanged |
| Request data | Lost (use flash attributes) | Kept |

## 3. How is PRG written?

```java
@PostMapping("/orders")
String create(@Valid OrderForm form, RedirectAttributes ra) {
    Long id = orderService.create(form);
    ra.addFlashAttribute("msg", "Order placed");
    return "redirect:/orders/" + id;    // F5 only resends the GET
}
```

Without PRG, F5 on the result page resends the POST and can **create a duplicate order**.

## Follow-up questions

- **What does a REST API return after create?** `201 Created` with `Location`, no redirect.
- **Is PRG enough to stop duplicates?** No; a double click still sends two POSTs, so the server needs idempotency.
- **Trap:** "Redirect and forward only differ in URL." They also differ in request count and data lifetime.
