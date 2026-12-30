---
title: "DTOs, responses and validation for a Spring Boot REST API"
description: "A user API returns its entity directly: the password hash leaks, changing a name wipes the address, and granting a permission that doesn't exist reports success. Fixing each one with DTOs, proper status codes, a unique constraint and a PATCH that can tell \"not sent\" from \"sent null\"."
date: 2026-11-18
area: api-web
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [dto, response-entity, bean-validation, custom-constraint, mapstruct, springdoc]
---

:::summary
Don't let JPA entities travel in or out through the API. Accept one record with validation, and return another that holds only what the client may see. Creating something returns 201 with a `Location`, duplicate emails are left to the database's `UNIQUE` constraint, and PATCH has to know which fields the client didn't send.
:::

::::sheet
### Choosing the HTTP status and Location header
Returning an object directly always gives 200, so use `ResponseEntity` for 201 or 204. For 4xx errors, throw an exception and let `@RestControllerAdvice` handle it.

| Case | Return |
| --- | --- |
| Successful read | DTO, 200 |
| Create | `created(uri)`: 201 + `Location` |
| Delete | `noContent()`: 204, no body |
| Not found | Throw an exception, `@RestControllerAdvice` returns 404 |

### Success response format and ProblemDetail errors
Error bodies use **ProblemDetail** (RFC 9457), which Spring supports. Success bodies can be bare or wrapped in `data` and `meta`, but use one style everywhere.

- Don't repeat `statusCode` in the body, it can differ from the HTTP status
- ProblemDetail has `type`, `title`, `status`, `detail` and optional `errors`
- `@JsonInclude(NON_NULL)` drops null fields like `meta`
- Build your own page DTO instead of returning `Page<T>`

### Separate request and response DTOs
A **request DTO** describes what the client sends and has validation. A **response DTO** holds only the fields the client may see.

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

### What breaks when an entity is the request or response
Returning the `User` entity as JSON causes four failures. Accepting it as `@RequestBody` also allows **mass assignment**, because Jackson sets any `"roles"` the client adds.

```mermaid
flowchart TD
  E["Return User entity as JSON"] --> A["Leaks password hash, internal columns"]
  E --> B["LazyInitializationException or N+1"]
  E --> C["User → Role → User: endless recursion"]
  E --> D["Renaming a column breaks clients"]
```

### PATCH, assigning roles by id and duplicate emails
PATCH must tell an unsent field from one sent as null, and an ordinary DTO can't. A duplicate check in code only gives a readable message, while `UNIQUE` stops duplicates.

- Implement PATCH with JSON Merge Patch or `JsonNullable<T>`
- After `findAllById`, compare counts and return 404 for missing ids
- Accept ids as a `Set<Long>` to drop duplicates
- Catch the `UNIQUE` violation and return 409

### Remember
- Validation goes on request DTOs, not entities.
- Convert entities to DTOs in the service, while the transaction is open.
- Custom constraints return `true` for `null`.
- Turn off public Swagger UI in production.
### Interview points
- What does a create `POST` return? → 201 with a `Location` header for the new record.
- Why not return entities? → Data can leak, lazy loading fails, JSON recurses, and column changes break clients.
- PUT vs PATCH? → PUT replaces everything, PATCH changes only the fields sent.
### Common mistakes
- Building a 404 `ResponseEntity` by hand in every controller method.
- Using `@Size(max = 72)` for passwords, while BCrypt's limit is 72 bytes.
- Using `findAllById` results without comparing the id count.
::::

A month after the user API goes live there are four tickets. The JSON contains `password`, though hashed. The list page sometimes returns 500 with a `LazyInitializationException`. A customer changed their name with `PATCH {"name":"An"}` and lost their address. An admin granted permissions `[1, 2, 999]` and got a success message, although 999 has never existed.

## Separate request and response DTOs from the entity

**Don't let an entity in or out through the API. Use a separate record for each direction, holding only the allowed fields.**

| Using the entity for | Result |
| --- | --- |
| A response | Any column added later appears in the JSON |
| A lazy relation in a response | Fails when Jackson calls the getter after the transaction has closed |
| A two-way relation in a response | Loops forever. Jackson 3 in Boot 4 says `Document nesting depth (501) exceeds the maximum allowed` |
| A request | A client adds `"roles":[{"id":1}]` and becomes admin (mass assignment) |

```mermaid
flowchart LR
  C["Client"] -->|"Request DTO + validation"| CT["Controller"]
  CT --> SV["Service"]
  SV --> DB["Entity + UNIQUE in the DB"]
  SV -->|"Response DTO"| CT
  CT -->|"201 + Location / 204"| C
  SV -.->|"throws"| AD["ControllerAdvice → ProblemDetail"]
```

One record for the request, one for the response:

```java
public record CreateUserRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Email @Size(max = 255) String email,
        @NotBlank @Size(min = 8, max = 72) String password) {}   // 72: BCrypt only reads the first 72 bytes

public record UserResponse(Long id, String name, String email, List<String> roles) {
    static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getName(), u.getEmail(),
                u.getRoles().stream().map(Role::getName).sorted().toList());
    }
}

@PostMapping
public ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest req) {
    UserResponse created = userService.create(req);
    URI location = ServletUriComponentsBuilder.fromCurrentRequest()
            .path("/{id}").buildAndExpand(created.id()).toUri();     // .../api/v1/users/42
    return ResponseEntity.created(location).body(created);           // 201
}
```

- Call `UserResponse.from(user)` inside the service, while the transaction is open.
- Write a few dozen DTOs by hand. Beyond that use MapStruct with `unmappedTargetPolicy = ERROR`, so a forgotten field doesn't compile.

`@Size` counts characters while BCrypt counts bytes. A password of 30 times "ậ" passes validation, then fails with `password cannot be more than 72 bytes` and a 500. To stop it properly, write a constraint that counts bytes.

## Return 201 with Location on create, 204 on delete

**Return an object directly and Spring always sends 200, so creating and deleting need `ResponseEntity`.**

| Case | Return |
| --- | --- |
| Create | 201, with a `Location` header pointing at the new record |
| Delete | 204, no body |
| Error | Throw an exception; one `@RestControllerAdvice` turns it into a ProblemDetail listing all invalid fields ([how to build it](https://steelreed.com/en/posts/xu-ly-loi-spring-boot/)) |

If `Location` contains an internal host name behind Nginx, set `server.request.header.forwarded.strategy=framework` (before Boot 4.2, `server.forward-headers-strategy`). Successful responses can be bare or wrapped in `{data, meta}`, as long as the whole system does it one way.

## Prevent duplicate emails with a UNIQUE constraint

**Only a `UNIQUE` constraint in the database stops two requests from registering the same email at the same time.**

1. Trim the spaces and convert to lower case, otherwise `An@x.com` and `an@x.com` become two accounts.
2. Call `existsByEmail` for a readable message. Two simultaneous requests both pass this step.
3. Save, catch the `DataIntegrityViolationException` and return 409.

## PATCH overwrites with null, findAllById skips unknown ids

**An ordinary DTO can't tell which fields weren't sent, and `findAllById` doesn't report ids it can't find.**

| Call | What happens | Fix |
| --- | --- | --- |
| `PATCH {"name":"An"}` | `address` is `null` in the DTO and the mapper copies it to the entity | Tell "not sent" from "sent null to clear it"; Exercise 2 shows two ways |
| `findAllById` with three ids | Returns two permissions, no exception | Accept a `Set<Long>`, compare counts, return 404 with the missing ids |

PUT means replacing everything, so it doesn't have this `null` problem.

## Exercises

### Exercise 1: Find the bugs in an AI-written create-user API

An AI hands you this and calls it a "complete user API, validated". At least five things need fixing. How many can you find?

```java
@PostMapping("/users")
public User create(@Valid @RequestBody User user) {     // User is an @Entity with @Email, @Size on fields
    if (repo.existsByEmail(user.getEmail())) throw new DuplicateException();
    return repo.save(user);                             // returns 200
}
```

::::deep[Solution to Exercise 1]
- It accepts an entity: a client can add `"roles"` to grant itself permissions, or `"id": 5` to overwrite someone else.
- It returns an entity: the password hash leaks, and lazy loading errors and endlessly nested JSON are likely.
- The password is stored as it came, without hashing. Once you add the hashing, `@Size` on the entity checks the hash and no longer the password.
- `existsByEmail` followed by `save` still lets two simultaneous requests through. It needs `UNIQUE`, a 409, and a normalized email.
- It returns 200 instead of 201 with a `Location`.

Write a `@WebMvcTest` that checks four things: status 201, a `Location` header, no `password` in the JSON, and 409 for a duplicate email.
::::

### Exercise 2: Fix a PATCH that writes null to unsent fields

`PATCH /users/42` with the body `{"name":"An"}` turns `address` into null, because the code calls `mapper.updateEntity(dto, user)` with a DTO holding every field. Suggest two fixes and say which one you'd choose.

::::deep[Solution to Exercise 2]
The first is JSON Merge Patch (RFC 7396). Take the body as a `JsonNode`, merge it into the current data, then validate the result. A field that isn't in the body stays as it was, and a field set to `null` is cleared.

The second is `JsonNullable<T>` from `jackson-databind-nullable`. Each field has three states: not sent, sent as null, sent with a value. The mapper copies only the fields that are present. With Jackson 3 you have to register `JsonNullableJackson3Module`.

For a resource with few fields I'd take the second, because the DTO keeps its types and validation works as usual. With many nested fields, merge patch is shorter.

Either way you need two tests: a missing field keeps its old value, and an explicit `null` clears it.
::::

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
