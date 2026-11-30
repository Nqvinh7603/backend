---
title: "How does @RequestMapping differ from @GetMapping? When do you use @PathVariable, @RequestParam and @RequestBody?"
level: junior
access: free
order: 320
subtopic: web-mvc
tags: [spring-mvc, request-mapping, binding]
posts: [thiet-ke-rest-api-spring-boot, spring-mvc-dispatcherservlet-va-view]
related: [spring-controller-vs-restcontroller, spring-mvc-dispatcherservlet-request-flow, bean-validation-request-dto]
---

## Short answer

**`@RequestMapping`** is the base annotation: it maps URL, HTTP method, headers and content type to a method. **`@GetMapping`, `@PostMapping`, `@PutMapping`, `@PatchMapping`, `@DeleteMapping`** are shortcuts with the method already set. Request data reaches parameters from three sources: **`@PathVariable`** reads the **path**, **`@RequestParam`** reads the **query string or form**, **`@RequestBody`** reads the **body** (usually JSON) into an object.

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

## Summary

- `@RequestMapping` is the base; `@GetMapping` and friends are per-method shortcuts.
- Prefix at class level, shortcuts at method level.
- Path: id; query: filtering/paging; body: create/update data.
- `@RequestParam` is required by default.

## Follow-up questions

- **Why do you sometimes need `@PathVariable("id")`?** When code is compiled without the `-parameters` flag, Spring can't read parameter names; Spring Boot's Maven/Gradle plugins turn the flag on.
- **Bind many query params into one object?** Drop the annotation and take a class/record as the parameter (data binding), e.g. `UserFilter filter`.
- **Can a GET have a body?** HTTP doesn't forbid it, but many proxies and clients drop it; for complex filters use `POST /users/search`.
- **Trap:** "Sensitive data in the query string is fine because there's HTTPS." The URL still lands in access logs, browser history and the `Referer` header.
