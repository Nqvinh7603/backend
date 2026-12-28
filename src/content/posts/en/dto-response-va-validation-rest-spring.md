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

A month after the user API goes live there are four tickets. The mobile team sees `password` in the JSON, hashed but still there. The list page sometimes returns 500 with a `LazyInitializationException`. A customer changed their name with `PATCH {"name":"An"}` and lost their address. An admin granted the permissions `[1, 2, 999]` and got a success message, although permission 999 has never existed.

The controller is only a few lines long; it takes a `User` and returns a `User`. All four bugs come from there, or from places where the author assumed Spring would report an error.

## Separate request and response DTOs from the entity

The `User` entity maps to a database table. Return it directly and any column added later appears in the JSON as well. Jackson also calls every getter in turn: it fails when it touches a lazy relation after the transaction has closed, and it goes round forever when `User` points to `Role` and `Role` points back to `User`. With Jackson 3 in Boot 4 you'll see `Document nesting depth (501) exceeds the maximum allowed`.

Accepting an entity as the request is more dangerous. A client adds `"roles":[{"id":1}]`, Jackson sets it on the entity, and users can grant themselves admin rights. This vulnerability is called mass assignment.

```mermaid
flowchart LR
  C["Client"] -->|"Request DTO + validation"| CT["Controller"]
  CT --> SV["Service"]
  SV --> DB["Entity + UNIQUE in the DB"]
  SV -->|"Response DTO"| CT
  CT -->|"201 + Location / 204"| C
  SV -.->|"throws"| AD["ControllerAdvice → ProblemDetail"]
```

The fix is two records, one for each direction:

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

Call `UserResponse.from(user)` inside the service, while the transaction is open. With a few dozen DTOs, writing them by hand like this stays readable. Beyond that use MapStruct with `unmappedTargetPolicy = ERROR`, so a forgotten field doesn't compile.

The password line has a bug that is easy to miss. `@Size` counts characters while BCrypt counts bytes, and an accented Vietnamese letter takes two or three of them. A password of 30 times "ậ" passes validation, then Spring Security throws `password cannot be more than 72 bytes` and the customer gets a 500. To stop it properly, write a constraint of your own that counts bytes.

## Return 201 with Location on create, 204 on delete

Return an object directly and Spring always sends 200. Creating something should give 201 with a `Location` header pointing at the new record; deleting gives 204 with no body. These two cases need `ResponseEntity`. If the app sits behind Nginx and `Location` contains an internal host name, set `server.request.header.forwarded.strategy=framework` (before Boot 4.2 it was `server.forward-headers-strategy`).

For errors, don't build a response in every method. Throw an exception and let one `@RestControllerAdvice` turn it into a ProblemDetail that lists all the invalid fields at once. The [post on error handling](https://steelreed.com/en/posts/xu-ly-loi-spring-boot/) builds that part from start to finish. Successful responses can be bare or wrapped in `{data, meta}`, as long as the whole system does it one way.

## Prevent duplicate emails with a UNIQUE constraint

Checking `existsByEmail` before `save` looks sensible, but it isn't enough. When two requests register the same email at the same time, both see that it doesn't exist, both save, and you have two accounts. Only a `UNIQUE` constraint in the database stops that. Catch the `DataIntegrityViolationException` and return 409. Keep the `existsByEmail` check too, so the client gets a readable message.

Before saving, trim the spaces and convert to lower case, otherwise `An@x.com` and `an@x.com` become two accounts.

## PATCH overwrites with null, findAllById skips unknown ids

When the client sends `{"name":"An"}`, Jackson builds a DTO with `address` set to `null`. The mapper copies every field to the entity, the `null` included. In an ordinary DTO, "not sent" and "sent null to clear it" look exactly alike. PUT means replacing everything, so it doesn't have this problem. PATCH needs a way to tell them apart, and Exercise 2 goes through two ways to do it.

Permission 999 got through because `findAllById` skips ids it can't find without reporting an error. Give it three ids, get two permissions back, with no exception. Accept ids as a `Set<Long>`, compare the counts before and after, and if some are missing return 404 with the ones you couldn't find.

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
