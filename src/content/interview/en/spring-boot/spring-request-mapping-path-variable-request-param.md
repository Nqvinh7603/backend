---
title: "How does @RequestMapping differ from @GetMapping? When do you use @PathVariable, @RequestParam and @RequestBody?"
level: junior
access: pro
order: 320
subtopic: web-mvc
tags: [spring-mvc, request-mapping, binding]
posts: [thiet-ke-rest-api-spring-boot, spring-mvc-dispatcherservlet-va-view]
related: [spring-controller-vs-restcontroller, spring-mvc-dispatcherservlet-request-flow, bean-validation-request-dto]
quiz:
  question: "Endpoint `GET /orders` has a parameter `@RequestParam String status`. A client calls `/orders` without `status`. What happens?"
  options:
    - "`400 Bad Request`, because `@RequestParam` is required by default"
    - "`status` is `null` and the method runs normally"
    - "`status` is an empty string and the method runs normally"
    - "`404 Not Found` because the request does not match the mapping"
  answer: 0
  why: "`@RequestParam` defaults to `required = true`, so a missing one is a 400. For optional ones use `required = false`, `defaultValue`, or `Optional`."
  wrong:
    - "It is `null` only with `required = false`. By default Spring raises an error before the method is entered."
    - "An empty string is what `status=` with no value gives. Here the parameter is absent, so the method is never called."
    - "The path and HTTP method still match the mapping, so it is not `404`. A missing required parameter is a request error: `400`."
---

## Short answer

`@RequestMapping` is the base annotation; `@GetMapping`, `@PostMapping`… are shortcuts with the HTTP method built in. Data comes from the path (`@PathVariable`), the query string (`@RequestParam`) or the JSON body (`@RequestBody`).

```mermaid
flowchart TD
  R["PUT /orders/42?notify=true<br/>with JSON body"] -->|"path"| P["@PathVariable id = 42"]
  R -->|"query string"| Q["@RequestParam notify"]
  R -->|"body"| B["@RequestBody OrderRequest"]
```

**3 points to say:**

1. Path for ids, query for filters, body for data.
2. Prefix on the class, shortcuts on methods.
3. `@RequestParam` is required by default.

## 1. The three parts of `PUT /orders/42?notify=true`

The `42` says which order to change, so it sits in the path and goes to `@PathVariable`. `notify=true` is an extra option after the `?`, read with `@RequestParam`. The new content of the order is in the body, and Spring turns that JSON into an object through `@RequestBody`.

Other endpoints split the same way. Search keywords, filters and page numbers go in the query; data to create or update goes in the body.

## 2. `@RequestMapping` on the class, `@GetMapping` on the method

```java
@RestController
@RequestMapping("/api/users")            // shared prefix
class UserController {
    @GetMapping("/{id}") UserResponse get(@PathVariable long id) { ... }
    @PostMapping UserResponse create(@Valid @RequestBody CreateUserRequest req) { ... }
}
```

The `/api/users` prefix is written once on the class, so the two methods become `GET /api/users/{id}` and `POST /api/users`. If you do use `@RequestMapping` on a method, set `method = ...`; without it the method accepts every HTTP method, `DELETE` included.

## 3. A missing required `@RequestParam` returns `400`

Declare `@RequestParam String status`, let a client call `/orders` without `status`, and Spring returns `400` before the method is entered. If a parameter may be absent, say so:

```java
@GetMapping
List<UserResponse> search(@RequestParam(required = false) String keyword,
                          @RequestParam(defaultValue = "0") int page) { ... }
```

Here a missing `keyword` becomes `null` and a missing `page` becomes `0`.

## Follow-up questions

- **Wrong type, like `/users/abc` with `long id`?** Spring returns `400`.
- **Can many query params go into one object?** Yes, use a record as the parameter, no annotation needed.
- **Trap:** HTTPS encrypts the URL in transit, but server access logs and browser history usually still keep the full URL. A token or password in the query stays there.
