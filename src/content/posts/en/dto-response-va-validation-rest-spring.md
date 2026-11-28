---
title: "DTOs, responses and validation for a Spring Boot REST API"
description: "ResponseEntity with 201 + Location and 204, envelope or bare body, record DTOs instead of entities, mapping entities to DTOs, PUT versus PATCH, relations sent as ids, custom constraints, normalizing before the uniqueness check, Swagger and pagination on Spring Boot 4."
date: 2026-11-18
area: api-web
level: mid
kind: practice
series: backend-fundamentals
tags: [dto, response-entity, bean-validation, custom-constraint, mapstruct, springdoc]
---

A controller that runs is not yet an API that is easy and safe to use: wrong status codes, a leaked password hash, a PATCH that wipes data, unknown ids silently ignored. This post walks through each decision at the HTTP edge, with code that ran in the HR lab (users, roles, permissions). Read the [REST conventions](/en/posts/thiet-ke-rest-api-spring-boot) and [centralized error handling](/en/posts/xu-ly-loi-spring-boot) posts first.

:::summary
- `POST` that creates returns **201 + `Location`**, `DELETE` returns **204 with no body**, errors are thrown.
- Success: a small envelope (`data`, `meta`) or a bare body; errors: **ProblemDetail**; never repeat the status in the body.
- Never return entities: leaked password, `LazyInitializationException`, recursive JSON, schema locked in.
- Request DTOs and response DTOs are two different contracts; a record plus `from()` is enough.
- PATCH must tell "not sent" from "sent as null".
- `findAllById` **silently skips** unknown ids: compare the counts and return 404.
- Trap #1: validation on the entity instead of the DTO, and trusting a duplicate check instead of `UNIQUE`.

**Picture it:** DTOs are a bank counter: customers only see the form and the receipt, never the ledger behind the glass.
:::

**At a glance:**

```mermaid
flowchart LR
  C[Client] -->|"Request DTO + validate"| CT[Controller]
  CT --> SV[Service]
  SV --> DB["Entity + UNIQUE in DB"]
  SV -.-> FA["findAllById: compare counts → 404"]
  SV -->|Response DTO| CT
  CT -->|"201 + Location / 204"| C
  SV -.->|throws exception| AD[ControllerAdvice]
  AD -->|ProblemDetail| C
```

::::sheet
### The right status and headers
Returning an object directly always gives 200. For 201 or 204 return a **`ResponseEntity`**; for 4xx errors **throw an exception** and let a `@RestControllerAdvice` handle it.

| Case | Return |
| --- | --- |
| Successful read | DTO, 200 |
| Create | `created(uri)`: 201 + `Location` |
| Delete | `noContent()`: 204, no body |
| Not found | Throw; the advice returns 404 |

### Success bodies and error bodies
Errors use **ProblemDetail** (RFC 9457), a standard Spring supports out of the box. For success pick a slim envelope (`data`, `meta`) or a bare body, one style everywhere.

- Don't repeat `statusCode` in the body: two sources of truth drift
- ProblemDetail: `type`, `title`, `status`, `detail`, plus `errors`
- `@JsonInclude(NON_NULL)` drops null fields like `meta`
- Don't return `Page<T>` directly: build your own page DTO

### Never return entities
A **request DTO** is the input contract, with validation. A **response DTO** holds only fields allowed out. The entity is a storage detail.

```java
public record CreateUserRequest(
    @NotBlank @Size(max = 100) String name,
    @NotBlank @Email String email,
    @NotBlank @Size(min = 8, max = 72)
    String password) {}

public record UserResponse(Long id,
    String name, String email,
    List<String> roles) {}   // no password
```

### Where returning entities breaks
Four failures when `User` goes straight to JSON. Accepting an entity as `@RequestBody` also opens **mass assignment**: the client adds `"roles"` and Jackson sets it.

```mermaid
flowchart TD
  E["Return User entity as JSON"] --> A["Leaks password hash, internal columns"]
  E --> B["LazyInitializationException or N+1"]
  E --> C["User → Role → User: endless recursion"]
  E --> D["Renaming a column breaks clients"]
```

### PATCH, relations and duplicate checks
PATCH must tell **"not sent"** from **"sent as null"**; an all-nullable record can't. A duplicate check in code only gives a nice message; **`UNIQUE`** is the real guard.

- PATCH: JSON Merge Patch or `JsonNullable<T>`
- `findAllById` silently skips missing ids: compare counts, return 404
- Take ids as `Set<Long>`, not `List<Long>`
- Two requests pass `exists`: catch the `UNIQUE` error, return 409

### Remember
- Validation goes on request DTOs, not entities.
- Map entity to DTO inside the service transaction.
- Custom constraints return `true` for `null`.
- Turn off public Swagger UI in production.
### Interview points
- What does a create `POST` return? → 201 with a `Location` header to the resource.
- Why not return entities? → Data leaks, lazy loading, recursion, schema lock-in.
- PUT vs PATCH? → PUT replaces everything, PATCH only sent fields.
### Common mistakes
- Building a 404 `ResponseEntity` by hand in every controller method.
- `@Size(max = 72)` counts characters; BCrypt counts 72 bytes.
- Using `findAllById` results without comparing the id count.
::::

## 1. ResponseEntity: the right status and headers

**Key idea:** for 201, 204 or a custom header return a `ResponseEntity`; for 4xx/5xx throw an exception.

| Case | How to return | Notes |
| --- | --- | --- |
| Successful read | return the DTO, or `ResponseEntity.ok(body)` | 200 |
| Create | `ResponseEntity.created(uri).body(dto)` | 201, `Location` points to the new resource |
| Delete, logout | `ResponseEntity.noContent().build()` | 204, **no** body |
| Not found, duplicate | `throw new ResourceNotFoundException(...)` | the advice turns it into 404/409 |

```java
@PostMapping
public ResponseEntity<ApiResponse<UserResponse>> create(@Valid @RequestBody CreateUserRequest req) {
    UserResponse created = userService.create(req);
    URI location = ServletUriComponentsBuilder.fromCurrentRequest()
            .path("/{id}").buildAndExpand(created.id()).toUri();      // http://host/api/v1/users/42
    return ResponseEntity.created(location).body(ApiResponse.of("User created", created));
}

@GetMapping("/{id}")
public ApiResponse<UserResponse> get(@PathVariable Long id) {
    return ApiResponse.of(userService.get(id));   // not found: the service throws, the advice returns 404
}
```

Behind a reverse proxy, set `server.request.header.forwarded.strategy=framework` (before Spring Boot 4.2: `server.forward-headers-strategy=framework`), or `Location` carries the internal host.

:::pitfall[Building a 404 ResponseEntity in every controller method]{level=junior}
Each method doing `if (user == null) return ResponseEntity.status(NOT_FOUND).body(ApiResponse.notFound(...))` repeats everywhere, gets forgotten, and the error format drifts. The service throws `ResourceNotFoundException`; one `@RestControllerAdvice` turns it into 404 ([centralized error handling](/en/posts/xu-ly-loi-spring-boot)).
:::

::::deep[ServletUriComponentsBuilder]
`ResponseEntity` bundles status, headers and body; returning an object directly always gives 200. `ServletUriComponentsBuilder.fromCurrentRequest()` takes the scheme, host and path of the current request, so `Location` stays correct when the port or prefix changes; `framework` makes it read `X-Forwarded-*`. With the advice, the controller only keeps the happy path.
::::

## 2. Success bodies: envelope, bare body or ProblemDetail

**Key idea:** errors use ProblemDetail (RFC 9457); for success pick one style for the whole system, with no `statusCode`.

```java
/** Envelope for success bodies. Errors use ProblemDetail (RFC 9457). */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiResponse<T>(String message, T data, PageMeta meta) {
    public static <T> ApiResponse<T> of(T data) { return new ApiResponse<>(null, data, null); }
    public static <T> ApiResponse<T> of(String message, T data) { return new ApiResponse<>(message, data, null); }
    public static <T> ApiResponse<List<T>> page(List<T> items, PageMeta meta) { return new ApiResponse<>(null, items, meta); }
    public record PageMeta(int page, int size, long total, int pages) {}
}
```

:::tradeoff[Envelope or bare body for success responses]{level=mid}
| Style | Gain | Cost |
| --- | --- | --- |
| Bare body (`{"id":42,...}`) | True to HTTP, fewer bytes, easy to cache, clean OpenAPI clients | Pagination via headers (`Link`, `X-Total-Count`) or a page DTO |
| Envelope (`{"data":...,"meta":...}`) | Fixed place for `meta`, `message`, deprecation warnings; one unwrap function | Extra nesting, fiddlier generics in OpenAPI |
:::

::::deep[Why not repeat statusCode in the body]
- A common design gives every body `statusCode`, `message`, `data` (success) or `statusCode`, `message`, `error`, `details` (errors). Consistency is the right goal, but `statusCode` is a second source of truth that will disagree at some point (body says 200, header says 500 from a filter); clients, proxies and monitoring read the status line.
- A home-made error format when a standard exists: ProblemDetail has `type`, `title`, `status`, `detail`, `instance`, and allows extra fields such as `errors`; Spring Security and Spring MVC can both produce it.
- `@JsonInclude(NON_NULL)` drops null fields, so `GET /users/42` has no `"meta": null`; lab test: `jsonPath("$.meta").doesNotExist()`.
::::

## 3. DTOs: never return entities

**Key idea:** the request DTO is the input contract (with validation), the response DTO holds only fields allowed out; the entity never crosses the HTTP boundary.

```java
/** Input contract: validation lives here, not on the entity. */
public record CreateUserRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Email @Size(max = 255) String email,
        @NotBlank @Size(min = 8, max = 72) String password,   // 72: BCrypt only reads the first 72 bytes
        User.Gender gender) {}

/** Output contract: no password, no lazy collections. */
public record UserResponse(Long id, String name, String email, User.Gender gender,
                           List<String> roles, Instant createdAt) {
    static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getName(), u.getEmail(), u.getGender(),
                u.getRoles().stream().map(Role::getName).sorted().toList(), u.getCreatedAt());
    }
}
```

| Serializing the `User` entity | What happens |
| --- | --- |
| Data leak | the `password` hash and internal columns go out; every new column leaks too |
| Lazy loading | Jackson calls `getRoles()` after the transaction closed: `LazyInitializationException`, or open-in-view on and silent N+1 |
| Recursion | `User.roles` → `Role.users` → `User.roles`...: `StackOverflowError` or endless JSON |
| Coupling | renaming a column breaks clients; the API can't have its own computed fields |

Binding an entity as `@RequestBody` invites **mass assignment**: the client adds `"roles":[...]` or `"id":1` and Jackson sets it.

:::pitfall[Putting validation annotations on the entity]{level=mid}
`@NotBlank`, `@Email`, `@Size(min = 6)` for the password on the `User` entity: the entity stores the **hash**, so it checks the wrong thing; Hibernate validates other flows too (imports, password change); create and update need different rules. Input validation goes on the **request DTO**; the entity keeps `nullable = false`, `unique`, column length.
:::

::::deep[Records as DTOs]
A DTO (data transfer object) only carries data across a boundary. Records fit well: immutable, `equals`/`toString` for free, Jackson reads and writes them without setters. Compact constructors for normalising input, and why records make poor JPA entities, are in the [Java 17, 21 and 25 post](/en/posts/java-17-21-record-sealed-pattern-matching). A DTO only has the fields the client may send; the database is the last line.
::::

## 4. Mapping entities to DTOs

**Key idea:** with a few dozen DTOs, `from()` or a hand-written mapper is enough; mapping must happen **inside the service transaction**.

| Option | Pros | Cons |
| --- | --- | --- |
| Static factory (`UserResponse.from(user)`) | Short, sits next to the DTO | The DTO knows the entity |
| Hand-written mapper (`UserMapper` as a `@Component`) | Separates both sides, room for logic (masking an email, converting units) | Easy to forget a new field, needs mapping tests |
| MapStruct | Compile-time code, no reflection, `unmappedTargetPolicy = ERROR` | Another annotation processor, hidden logic, easy accidental `password` mapping |

The lab hit this for real: the controller called `user.getRoles()` after the service returned, and with `open-in-view=false` that threw `LazyInitializationException`. Fix: the service returns a fully built record.

::::deep[When to switch to MapStruct]
MapStruct is as fast as hand-written code and cuts boilerplate with hundreds of fields; the `ERROR` policy makes the compiler fail when a new field is forgotten. Its mapping errors confuse newcomers. Hand-written mappers are explicit, debuggable, and a reviewer sees exactly which fields go out. Suggestion: hand-write in small and medium projects; when mapping becomes repetitive work that eats review time, switch to MapStruct with the error policy.
::::

## 5. PUT, PATCH and relations by id

**Key idea:** PUT replaces everything; PATCH must tell `{"address": null}` (remove) from `{}` (keep); relations arrive as ids, checked before assigning.

| PATCH approach | Notes |
| --- | --- |
| JSON Merge Patch (RFC 7396, `application/merge-patch+json`) | Read as a `JsonNode`, apply to current state, validate the resulting DTO; clearest semantics |
| `JsonNullable<T>` (`jackson-databind-nullable`) | Three states: absent, null, has a value |
| Separate endpoint | A password change is `POST /users/{id}/password` requiring the current password |

Updating a role sends `permissionIds: [1, 2, 3]` and **replaces the whole set**, not additive:

```java
Set<Permission> loadAll(Set<Long> ids) {
    List<Permission> found = permissions.findAllById(ids);
    if (found.size() != ids.size()) {    // findAllById silently skips unknown ids
        Set<Long> foundIds = found.stream().map(Permission::getId).collect(Collectors.toSet());
        Long missing = ids.stream().filter(id -> !foundIds.contains(id)).findFirst().orElseThrow();
        throw new ResourceNotFoundException("Permission", "id", missing);
    }
    return new HashSet<>(found);
}

@Transactional
public Role replacePermissions(Long roleId, Set<Long> permissionIds) {
    Role role = roles.findWithPermissionsById(roleId)
            .orElseThrow(() -> new ResourceNotFoundException("Role", "id", roleId));
    role.replacePermissions(loadAll(permissionIds));   // clear() + addAll(): PUT semantics
    return role;                                       // dirty checking writes the join-table diff at commit
}
```

:::pitfall[findAllById doesn't fail on missing ids]{level=mid}
`findAllById(List.of(1L, 999L))` returns one element and throws nothing: the client gets 200 and silently loses permissions. Compare the counts and return 404 (or 400) naming the missing id. Take a `Set<Long>`, not a `List<Long>`: `[1, 1]` makes the count check report a false miss.
:::

::::deep[Set or List for @ManyToMany, and which side to delete from]
- PUT sends the whole resource: a missing field means reset it; its DTO looks like the create DTO. A record with all-nullable fields ends up with `address == null` in both PATCH cases. A password change is not "if password is not null, re-hash it" inside the user PUT.
- **Use a `Set`** for `@ManyToMany` collections. With a `List` (a "bag" in Hibernate terms), removing one element makes Hibernate delete **all** of the owner's rows in the join table and re-insert the rest. A `Set` deletes just the one row.
- **No `CascadeType.REMOVE`** on `@ManyToMany`: deleting a role would delete permissions shared with other roles.
- **Delete from the owning side** (the side with `@JoinTable`): Hibernate removes the join rows first. You often hear "deleting a role makes JPA clear the join table (cascade)": that's only true if `Role` owns `permission_role`. Deleting the inverse side (for example `Role` when `User.roles` owns `user_role`) hits a foreign key violation; detach the role from its users first, or refuse to delete a role in use.
- The lab has a `@DataJpaTest` for the permission replace: after `flush()` + `clear()` to force real SQL, the role only has the new permission and the `permissions` table still has both rows.
::::

## 6. Validation beyond the basics

**Key idea:** your own rules become constraints; cross-field rules go at class level; duplicate email belongs to the service and `UNIQUE`.

```java
@Override
protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
        HttpHeaders headers, HttpStatusCode status, WebRequest request) {
    List<Map<String, String>> errors = ex.getBindingResult().getFieldErrors().stream()
            .map(fe -> Map.of("field", fe.getField(), "message", String.valueOf(fe.getDefaultMessage())))
            .toList();
    ProblemDetail pd = problem(HttpStatus.BAD_REQUEST, "validation-failed", "Request body is invalid");
    pd.setProperty("errors", errors);
    return ResponseEntity.badRequest().body(pd);
}
```

**A custom constraint** = annotation + `ConstraintValidator`. `@StrongPassword` ran with Hibernate Validator 9 from Spring Boot 4:

```java
@Target({ElementType.FIELD, ElementType.RECORD_COMPONENT, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = StrongPasswordValidator.class)
public @interface StrongPassword {
    String message() default "must have 8-72 bytes, a letter and a digit";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

public class StrongPasswordValidator implements ConstraintValidator<StrongPassword, String> {
    @Override public boolean isValid(String v, ConstraintValidatorContext ctx) {
        if (v == null) return true;                                  // null is @NotBlank's job
        int bytes = v.getBytes(StandardCharsets.UTF_8).length;       // BCrypt reads at most 72 BYTES
        return bytes >= 8 && bytes <= 72
            && v.chars().anyMatch(Character::isLetter)
            && v.chars().anyMatch(Character::isDigit);
    }
}
```

The validator returns `true` for `null` so each annotation owns one rule; don't query the database in a validator.

:::pitfall[@Size(max = 72) counts characters, BCrypt counts bytes]{level=senior}
BCrypt uses only the first 72 **bytes**; `@Size(max = 72)` counts UTF-16 **characters**. 26 characters "ừ…1" (76 bytes) pass `@Size` but exceed BCrypt: two passwords differing only at the end match the same hash. `@StrongPassword` (counting bytes) rejects that string; or switch to Argon2 ([storing passwords](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)).
:::

**Normalize first, check second, `UNIQUE` is the guard:**

```java
String email = req.email().trim().toLowerCase(Locale.ROOT);
if (users.existsByEmailIgnoreCase(email)) throw new DuplicateResourceException("User", "email", email);
// UNIQUE is still the real guard: two concurrent requests can both pass the check above
User saved = users.save(new User(req.name().trim(), email, passwordEncoder.encode(req.password()), req.gender()));
```

Two parallel requests can both pass `exists`; `UNIQUE` stops the second row, so catch `DataIntegrityViolationException` and return 409.

::::deep[Validation tests, groups, validating in the service]
- The basics (`@Valid`, `MethodArgumentNotValidException`, returning all errors at once) are in the [error handling post](/en/posts/xu-ly-loi-spring-boot). A `@WebMvcTest` sends `{"name":" ","email":"not-an-email","password":"123"}` and asserts all three fields are in `errors`, plus `verify(userService, never()).create(any())`: an invalid request never reaches the service.
- Spring creates validators through the bean factory, so you can inject other beans.
- Vietnamese letters with diacritics take 2–3 bytes each. The lab uses `@Size(max = 72)`, so it still has this gap for non-ASCII passwords.
- **Create and update rules differ**: validation groups (`@NotBlank(groups = OnCreate.class)` then `@Validated(OnCreate.class)` in the controller, since `@Valid` doesn't take groups) or **two separate records**, `CreateUserRequest` and `UpdateUserRequest`. Two records read better with fewer traps; groups are only worth it when the DTOs are almost identical.
- **Validating in the service**: `@Validated` on the service class and `@Valid`/constraints on parameters make Spring check calls from a job or a Kafka consumer too. Violations throw `ConstraintViolationException`; map it in the advice, or the catch-all returns 500.
- The `exists` check only gives a friendly message. Normalize before saving because `UNIQUE` compares bytes: PostgreSQL treats `an@x.dev` and `AN@x.dev` as different values.
::::

::::deep[Class-level constraint: @PasswordsMatch, and the run results]
A rule across two fields goes on the whole record, then the error is attached to a specific field so the frontend highlights the right input:

```java
@PasswordsMatch
public record RegisterRequest(@NotBlank @Email String email,
                              @NotBlank @StrongPassword String password,
                              String confirmPassword) {}

public class PasswordsMatchValidator implements ConstraintValidator<PasswordsMatch, RegisterRequest> {
    @Override public boolean isValid(RegisterRequest r, ConstraintValidatorContext ctx) {
        if (r == null || r.password() == null) return true;
        if (r.password().equals(r.confirmPassword())) return true;
        ctx.disableDefaultConstraintViolation();               // attach the error to a field, not the object
        ctx.buildConstraintViolationWithTemplate(ctx.getDefaultConstraintMessageTemplate())
           .addPropertyNode("confirmPassword").addConstraintViolation();
        return false;
    }
}
```

Run results (JDK 21, `spring-boot-starter-validation` 4.0.3):

| Input | Errors |
| --- | --- |
| valid | none |
| `password` = "password" | `password`: must have 8-72 bytes, a letter and a digit |
| two different passwords | `confirmPassword`: passwords do not match |
| bad email, 76-byte password | three errors: `confirmPassword`, `email`, `password` |
| null password | only `password: must not be blank` |

Note: when `@NotBlank` already failed, `@StrongPassword` still runs (it returns `true` for null). To stop at the first error use `@GroupSequence`, but for most APIs returning every error at once is fine.
::::

## 7. Swagger/OpenAPI and pagination

**Key idea:** springdoc generates docs from controllers and DTOs, but don't leave it public in production; pagination returns `meta`.

| Concern | How |
| --- | --- |
| springdoc | `springdoc-openapi-starter-webmvc-ui` (the 3.x line for Spring Boot 4); UI `/swagger-ui/index.html`, JSON `/v3/api-docs` |
| Production | `springdoc.api-docs.enabled=false`, `springdoc.swagger-ui.enabled=false` in the prod profile, or behind authentication |
| Pagination | Take a `Pageable`, return `ApiResponse.page(items, new PageMeta(page, size, total, pages))` |
| Pages from 1 | `spring.data.web.pageable.one-indexed-parameters=true`, no manual `page - 1` |

::::deep[Securing Swagger, Page<T> and the size limit]
- With Spring Security, permit `/v3/api-docs/**`, `/swagger-ui/**`, `/swagger-ui.html`; declare a bearer `@SecurityScheme` so the "Authorize" button sends the JWT. Public API docs are a map for attackers.
- Sort whitelists and cursor pagination are in [advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao).

:::til[Page numbers from 1 without manual arithmetic]{level=mid}
A common approach converts `page - 1` when calling the repository and `+ 1` when responding. With `one-indexed-parameters`, `?page=1` is the first page. Pair it with `spring.data.web.pageable.max-page-size` (default 2000) to stop `?size=1000000`.

Don't serialize `Page<T>` directly: the `PageImpl` shape is not a stable contract, and Spring Data 3.3+ even logs a warning. Build your own page DTO, or enable `@EnableSpringDataWebSupport(pageSerializationMode = VIA_DTO)`.
:::
::::

## Exercises

### Exercise 1: Refactor the User API to be correct HTTP and safe

Task: the user API returns entities, always answers 200 and validates nothing. (1) Return 201 + `Location` on create and 204 on delete, (2) use request/response DTOs and never leak the password, (3) validate input and return all errors at once, (4) return 409 for a duplicate email, (5) write a `@WebMvcTest` that proves all of it.

::::deep[Solution to Exercise 1: a slice test that pins the contract]
The controller, DTOs and advice are the snippets in sections 1, 3 and 6. The part worth reading is the test, because it is the proof of the HTTP contract:

```java
@WebMvcTest(UserController.class)
class UserControllerWebMvcTest {
    @Autowired MockMvc mvc;
    @MockitoBean UserService userService;

    @Test @WithMockUser
    void createReturns201WithLocationAndNoPassword() throws Exception {
        when(userService.create(any())).thenReturn(new UserResponse(42L, "An", "an@example.dev",
                User.Gender.FEMALE, List.of(), Instant.parse("2026-01-01T00:00:00Z")));
        mvc.perform(post("/api/v1/users").with(csrf()).contentType(APPLICATION_JSON).content(VALID))
           .andExpect(status().isCreated())
           .andExpect(header().string("Location", endsWith("/api/v1/users/42")))
           .andExpect(jsonPath("$.data.password").doesNotExist())
           .andExpect(jsonPath("$.meta").doesNotExist());
    }

    @Test @WithMockUser
    void duplicateMapsTo409() throws Exception {
        when(userService.create(any())).thenThrow(new DuplicateResourceException("User", "email", "an@example.dev"));
        mvc.perform(post("/api/v1/users").with(csrf()).contentType(APPLICATION_JSON).content(VALID))
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.type").value(endsWith("duplicate-resource")));
    }
}
```

All four tests in this class (plus the validation test from section 6 and a malformed-JSON test that expects 400, not 500) pass on Spring Boot 4.0.3. `with(csrf())` is needed because the slice uses the default security chain, while the real chain disables CSRF for `/api/**`.

What a senior would add: tests for a separate `UpdateUserRequest`, a `@DataJpaTest` for the `UNIQUE` constraint (catch `DataIntegrityViolationException` → 409), and a contract test generated from OpenAPI so the frontend knows when the API changes.
::::

## Remember

- [ ] 200, 201 + `Location`, 204; errors are thrown to the advice.
- [ ] Errors are ProblemDetail; no `statusCode` in the body.
- [ ] Never return entities: data leak, lazy loading, recursion, schema coupling.
- [ ] PATCH tells "sent null" from "not sent".
- [ ] `findAllById` needs a count check; `UNIQUE` is the real duplicate guard.
- [ ] Custom constraints return `true` for `null`; cross-field rules go at class level.

## Useful phrases for interviews

- "Request and response DTOs are two separate contracts, and the entity never crosses the HTTP boundary."
- "A create returns 201 with a Location header; a delete returns 204 with no body."
- "The HTTP status is the single source of truth, so I don't repeat it in the body."
- "Errors are ProblemDetail everywhere, including the ones from the security filters."
- "Binding the entity directly opens the door to mass assignment."
- "With merge patch, null means remove and a missing field means keep."
- "findAllById silently skips unknown ids, so I compare the counts and return a 404."
- "The exists check is for a nice message; the unique constraint is the real guard against races."
- "BCrypt only reads 72 bytes, so the limit has to be in bytes, not characters."
- "I'd hand-write mappers in a small codebase and move to MapStruct with an error policy when mapping becomes busywork."

