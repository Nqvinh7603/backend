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

**`@RequestMapping`** is the base annotation; **`@GetMapping`, `@PostMapping`…** are shortcuts with the HTTP method built in. Data comes from three places: **`@PathVariable`** (path), **`@RequestParam`** (query), **`@RequestBody`** (JSON body).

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

## 1. How do you write a tidy controller?

Like a postal address: the house number (path), a note like "deliver in office hours" (query), and the goods in the box (body).

```java
@RestController
@RequestMapping("/api/users")            // shared prefix
class UserController {
    @GetMapping("/{id}") UserResponse get(@PathVariable long id) { ... }
    @PostMapping UserResponse create(@Valid @RequestBody CreateUserRequest req) { ... }
}
```

## 2. Where does each annotation read from?

| Annotation | Example request | Typical use |
|---|---|---|
| `@PathVariable` | `GET /users/10` | Id |
| `@RequestParam` | `GET /users?keyword=an&page=1` | Filtering, paging |
| `@RequestBody` | `POST /users` + JSON | Create, update |

## 3. How do you declare optional parameters?

`@RequestParam` is **required by default**: missing means **`400`**.

```java
@GetMapping
List<UserResponse> search(@RequestParam(required = false) String keyword,
                          @RequestParam(defaultValue = "0") int page) { ... }
```

## Follow-up questions

- **Wrong type (`/users/abc` with `long id`)?** Spring returns `400`.
- **Many query params into one object?** Use a record as the parameter, no annotation needed.
- **Trap:** "Sensitive data in the query is fine over HTTPS." URLs still land in logs and browser history.
