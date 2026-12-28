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

`@RestController` is `@Controller` plus `@ResponseBody`, so the return value is written straight to the body. In a `@Controller`, a returned string is the name of a view to render as HTML. Post/Redirect/Get: after handling a POST, redirect to a GET page.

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

## 1. `@ResponseBody` decides whether a string is a view or the body

Take the same line, `return "orders"`. In a `@Controller`, Spring looks for a template named `orders` and sends back an HTML page. In a `@RestController`, the client gets the word `orders` in the body.

APIs usually return an object, such as `return orderDto`, and Spring turns it into JSON. If an app serves both HTML pages and an API, keep them in separate controllers; that reads better than `@ResponseBody` on individual methods.

## 2. Redirect starts a new request, forward stays in the old one

With `redirect:/orders/42`, the server answers 302 and the browser calls the new URL. The address bar changes and the old request's attributes are gone. To carry a message to the next page, use a flash attribute.

With `forward:/orders/42`, the server passes the request on internally. The browser sees one request, the URL stays the same and the attributes are still there. After writing data, choose redirect.

## 3. Post/Redirect/Get prevents a duplicate order on F5

```java
@PostMapping("/orders")
String create(@Valid OrderForm form, RedirectAttributes ra) {
    Long id = orderService.create(form);
    ra.addFlashAttribute("msg", "Order placed");
    return "redirect:/orders/" + id;    // F5 only resends the GET
}
```

If this method rendered the result page directly, the browser's last request would still be the POST. The customer presses F5, confirms the resend, and there is a second order.

## Follow-up questions

- **What does a REST API return after a create?** `201 Created` with a `Location` header, no redirect.
- **Is PRG enough to stop duplicates?** No. A double click on the order button still sends two POSTs, so the server needs idempotency.
- **Trap:** `return "redirect:/orders/42"` in a `@RestController` redirects nobody; the client gets that literal string with status 200. Return a `ResponseEntity` with a 3xx status and `Location` there.
