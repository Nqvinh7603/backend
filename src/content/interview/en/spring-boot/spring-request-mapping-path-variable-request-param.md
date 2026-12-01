---
title: "How does @RequestMapping differ from @GetMapping? When do you use @PathVariable, @RequestParam and @RequestBody?"
level: junior
access: free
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
---

## Short answer

**`@RequestMapping`** is the base annotation; **`@GetMapping`, `@PostMapping`…** are shortcuts with the HTTP method built in. Request data reaches parameters from three sources: **`@PathVariable`** (path), **`@RequestParam`** (query string, form), **`@RequestBody`** (JSON body).

```mermaid
flowchart TD
  R["PUT /orders/42?notify=true<br/>with JSON body"] -->|"path"| P["@PathVariable id = 42"]
  R -->|"query string"| Q["@RequestParam notify"]
  R -->|"body"| B["@RequestBody OrderRequest"]
```

**3 points to say:**

1. **`@RequestMapping`** is the base (URL, method, headers, content type); put the prefix on the class, **shortcuts** on methods.
2. **Path** for ids, **query** for filtering/paging, **body** for create/update data.
3. **`@RequestParam` is required by default** (missing means `400`): use `required = false`, `defaultValue` or `Optional`.

## 1. How do you write a tidy controller?

```java
@RestController
@RequestMapping("/api/users")                 // shared prefix at class level
class UserController {
    @GetMapping("/{id}")                       // = @RequestMapping(value="/{id}", method=GET)
    UserResponse get(@PathVariable long id) { ... }
    @PostMapping
    UserResponse create(@Valid @RequestBody CreateUserRequest req) { ... }
}
```

`@RequestMapping` at class level gives the prefix; at method level use the shortcuts for clarity.

## 2. Where does each annotation read from?

| Annotation | Source | Example request | Typical use |
|---|---|---|---|
| `@PathVariable` | Path | `GET /users/10` | Resource id |
| `@RequestParam` | Query string, form | `GET /users?keyword=an&page=1` | Filtering, search, paging |
| `@RequestBody` | Body | `POST /users` + JSON | Create, update |

## 3. How do you declare optional parameters?

```java
@GetMapping
List<UserResponse> search(@RequestParam(required = false) String keyword,
                          @RequestParam(defaultValue = "0") int page) { ... }
```

`@RequestParam` is **required** by default: missing means `400`. Use `required = false`, `defaultValue` or `Optional<String>`.

## 4. What about type conversion errors?

`GET /users/abc` with `long id` throws `MethodArgumentTypeMismatchException` and Spring returns `400`. Malformed JSON in the body throws `HttpMessageNotReadableException`, also `400`. Handle them in `@RestControllerAdvice` so they come back in the shared error format.

## Follow-up questions

- **Why do you sometimes need `@PathVariable("id")`?** When code is compiled without the `-parameters` flag, Spring can't read parameter names; Spring Boot's Maven/Gradle plugins turn the flag on.
- **Bind many query params into one object?** Drop the annotation and take a class/record as the parameter (data binding), e.g. `UserFilter filter`.
- **Can a GET have a body?** HTTP doesn't forbid it, but many proxies and clients drop it; for complex filters use `POST /users/search`.
- **Trap:** "Sensitive data in the query string is fine because there's HTTPS." The URL still lands in access logs, browser history and the `Referer` header.
