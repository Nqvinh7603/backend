---
title: "Form binding and validation in Spring MVC"
description: "How form data becomes an object, why you shouldn't bind the entity directly, Bean Validation with BindingResult, showing errors in Thymeleaf, field-level and class-level custom validators, and a user CRUD lab with PRG, flash attributes and delete over POST."
date: 2026-11-18
area: spring
level: mid
kind: practice
series: backend-fundamentals
tags: [spring-mvc, form-binding, bean-validation, bindingresult, mass-assignment, thymeleaf]
---

> **Spring MVC end to end** series: [1. Maven and project layout](/en/posts/maven-va-cau-truc-du-an-spring-boot) · [2. DispatcherServlet and views](/en/posts/spring-mvc-dispatcherservlet-va-view) · **3. Forms and validation** · [4. Form login with Spring Security](/en/posts/spring-security-form-login) · [5. Sessions and remember-me](/en/posts/spring-session-va-remember-me) · [6. File upload](/en/posts/upload-file-spring-mvc) · [7. Cart and checkout](/en/posts/gio-hang-va-dat-hang-spring) · [8. Pagination and dynamic filters](/en/posts/phan-trang-va-loc-dong-jpa-specification)

A server-rendered web app lives on forms: create a user, edit a product, sign up, check out. This post follows the data from the moment the browser sends `name=value` strings to the moment the controller holds a validated object and the page shows each error under the right field. The REST side (errors returned as JSON) is in the post on [error handling and DTO validation](/en/posts/xu-ly-loi-spring-boot); this one covers HTML forms.

:::summary
- `@ModelAttribute` creates an object and copies each request parameter into it through a `WebDataBinder`, converting types (String → enum, number, date). A failed conversion is a **binding error** (`typeMismatch`), not a validation error.
- Don't bind the entity directly: a client that adds `role=ADMIN` gets it written. Use a **form DTO** with only the editable fields.
- Bean Validation is the **spec**, Hibernate Validator is the **implementation**. `spring-boot-starter-validation` brings both; don't pin a version yourself.
- `BindingResult` must come **right after** the `@Valid` parameter. Put it anywhere else and the handler never runs: the user gets a 400 instead of the form with errors.
- A class-level validator (compare two fields) and a validator with an injected repository (email taken) both work, but a taken email still needs a **unique constraint** in the database.
- After a successful POST, **redirect** (PRG) and pass the message as a flash attribute. Delete with POST + CSRF, never with a GET link.

**Picture it:** the binder is a clerk copying a paper form into a file; the validator is the reviewer. Writing letters into a number box is the clerk's error (binding); a correctly copied file with a missing signature is the reviewer's (validation).
:::

::::sheet
### How a form becomes an object
The browser only sends **strings**. Spring creates the form object, **`WebDataBinder`** copies and converts each parameter, records errors in **`BindingResult`**, and only then validates.

```mermaid
flowchart TD
  A["Request: all strings"] --> B["Create the form object"]
  B --> C["WebDataBinder copies + converts"]
  C -->|conversion fails| E["Binding error: typeMismatch"]
  C --> D["Bean Validation: @Valid"]
  D --> R["BindingResult collects all errors"]
  E --> R
```

### Form DTOs, not entities
The binder copies **every** parameter that matches a field name. Bind an entity directly and a client sending `role=ADMIN` gets it saved (**mass assignment**). A form DTO holds only editable fields.

- Entity `User` has `role`, `passwordHash`: dangerous
- `UserForm` has only the form's fields: safe
- `save()` with an id from the form overwrites missing columns

### Bean Validation
**Bean Validation** is the spec (annotations, API), **Hibernate Validator** the implementation. `spring-boot-starter-validation` brings both.

| Annotation | Rejects | Still passes |
| --- | --- | --- |
| `@NotNull` | `null` | `""` |
| `@NotEmpty` | `null`, empty | `"   "` |
| `@NotBlank` | `null`, empty, whitespace only | |

### BindingResult right after @Valid
`BindingResult` belongs to the parameter **right before it**. Missing or misplaced, the handler never runs and the user gets a 400.

```java
@PostMapping("/register")
String register(@Valid @ModelAttribute("form")
        RegisterForm form, BindingResult result,
        RedirectAttributes ra) {
    if (result.hasErrors()) return "auth/register";
    users.save(toUser(form));
    ra.addFlashAttribute("message", "Registered");
    return "redirect:/login"; // PRG
}
```

### Custom validators and the DB
An annotation with `@Constraint` plus a `ConstraintValidator` class: put it on a field to check one value, on the class to compare two fields (password confirmation).

- Duplicate emails still need a **unique constraint** in the DB
- `@Size` must match the column length, default `varchar(255)`
- Browser validation is a convenience; only the server is trusted

### Remember
- A conversion failure is a binding error, not a validation error.
- Receive forms as DTOs, not entities.
- `BindingResult` goes right after the `@Valid` parameter.
- After a POST, redirect and report with a flash attribute.
### Interview points
- Bean Validation vs Hibernate Validator? → The spec and its reference implementation.
- How to prevent mass assignment? → A form DTO with only allowed fields.
- Email validator exists; still need unique? → Yes; concurrent requests both insert.
### Common mistakes
- Misplacing `BindingResult`, so users see a 400 page instead of form errors.
- Deleting through a GET link instead of a POST with CSRF.
- `@Size` larger than the DB column: long input passes validation, fails as a 500.
::::


## 1. How form data becomes an object

**Key idea:** the browser sends only strings. Spring creates the form object, uses a `WebDataBinder` to copy and convert each parameter, records failures in a `BindingResult`, and only then runs validation.

A form involves two requests. `GET` opens it: the controller puts an empty object (or existing data) into the `Model`, and the view uses it to fill the inputs. `POST` submits it: the body is `application/x-www-form-urlencoded`, for example `fullName=Alice&role=USER`.

```mermaid
sequenceDiagram
    participant B as Browser
    participant D as DispatcherServlet
    participant W as WebDataBinder
    participant V as Validator
    participant C as Controller
    B->>D: POST /register (fullName=Al, role=BOSS)
    D->>W: Create RegisterForm, copy and convert each parameter
    W-->>D: Conversion errors go into BindingResult
    D->>V: @Valid present, run Bean Validation
    V-->>D: Constraint errors go into the same BindingResult
    D->>C: register(form, bindingResult)
    C-->>B: Errors mean re-render the form, otherwise redirect
```

- **Creating the object**: a class with a no-arg constructor is created with it, then setters are called. A record, or a class with exactly **one** public constructor with parameters, gets request parameters passed straight into that constructor (constructor binding, Spring 6.1+).
- **Converting**: the `ConversionService` turns `"USER"` into `Role.USER`, `"2026-11-18"` into a `LocalDate` (with `@DateTimeFormat`), `"APPLE,DELL"` into a `List<String>`.
- **Conversion errors**: `role=BOSS` isn't a valid enum constant, so the binder records error code `typeMismatch` on `role` and leaves the field empty. In my run: `errors=2 [role:typeMismatch, fullName:NotBlank]`, both kinds in one `BindingResult`.

:::til[A typeMismatch error is a binding error, not a validation error]{level=mid}
A `@NotNull` on `role` never sees the word `BOSS`; it only sees an empty field because the binder already rejected the value. The default `typeMismatch` message is a long exception sentence you don't want users to read. Define your own in `messages.properties` by error code, for example `typeMismatch.form.role=Invalid role`.
:::

::::deep[Error codes, messages.properties and @InitBinder]
Every error carries a list of codes, from specific to general. A `@NotBlank` error on `form.fullName` produces:

```text
NotBlank.form.fullName, NotBlank.fullName, NotBlank.java.lang.String, NotBlank
```

Spring looks them up in `messages.properties` in that order and uses the first one it finds. So you can write one generic `NotBlank=Must not be empty` plus a few field-specific ones. Inside an annotation, `message = "{user.phone.invalid}"` is also resolved as a key.

`@InitBinder` customises the binder for one controller (or for all of them inside a `@ControllerAdvice`):

```java
@InitBinder("form")                       // only for the model attribute named "form"
void init(WebDataBinder b) {
    b.registerCustomEditor(String.class, new StringTrimmerEditor(true)); // "  " -> null
}
```

`StringTrimmerEditor(true)` trims whitespace and turns empty strings into `null`, so both `@NotNull` and `@NotBlank` catch an empty input, and the database never stores `"   "`.
::::

## 2. A form DTO instead of the entity

**Key idea:** the binder copies **every** parameter whose name matches a field. Bind the entity and the client can change columns that aren't on the form (`role`, `passwordHash`). A form DTO holds only what the user is allowed to send.

The bug is called **mass assignment**: the app takes a whole object from the request and saves it without filtering fields. A form with no `role` input doesn't mean the request has no `role`; anyone can add one with DevTools or `curl`.

The course binds the `User` entity directly in every lab. My lab uses `RegisterForm` (email, full name, password, confirm password) and `UserForm` for the admin page (full name, phone, role). The test `registerIgnoresInjectedRole` adds `role=ADMIN` to a sign-up: the new user is still `USER`, and the password is stored as `{bcrypt}...`.

:::pitfall[Binding the entity directly invites mass assignment]{level=mid}
`@ModelAttribute User user` followed by `userRepository.save(user)` lets a client send `role=ADMIN`, `id=1` (overwrite someone else), or `passwordHash=...`. It falls under OWASP's Broken Access Control ([web attacks post](/en/posts/tan-cong-web-va-owasp-top-10)).

The fix: a separate form DTO per screen, and the controller or service copies each field onto the entity. A few more lines of code, and the entity never receives raw request data.
:::

:::pitfall[setAllowedFields doesn't stop constructor binding]{level=senior}
A common "patch" is to keep the entity and call `binder.setAllowedFields("fullName", "phone")`. I tried it on Spring Boot 3.5.9 with an `AppUser` entity that has exactly one public constructor `(email, passwordHash, fullName, role)`: sending `role=ADMIN&passwordHash=x` **still put both into the object**, because Spring 6.1+ passes parameters through the constructor, and the allow-list only filters the setter phase. With a setter-only class, the same configuration blocked `role` as expected.

Lesson: an allow-list is a secondary defence that silently stops working when someone adds a constructor. A form DTO is the reliable fix.
:::

## 3. Bean Validation: spec and implementation

**Key idea:** Jakarta Bean Validation is the shared rulebook (annotations like `@NotBlank`, `@Email`, the `Validator` API); Hibernate Validator is the library that implements it. Adding `spring-boot-starter-validation` is all you need.

The course asks "Hibernate Validator or Jakarta Validation, pick one" and adds `hibernate-validator:8.0.1.Final` by hand. Both ideas are off.

:::pitfall[Hibernate Validator is not an alternative to Bean Validation]{level=junior}
Your code imports `jakarta.validation.constraints.*` (the spec), and at runtime it needs an implementation; Hibernate Validator is the reference one. There's no "pick one": you code against the spec's API and the library runs underneath.

`spring-boot-starter-validation` pulls in the Hibernate Validator version Boot was tested with. Pinning a version yourself makes keeping it compatible your job. Only import `org.hibernate.validator.constraints.*` when you need a Hibernate-specific annotation such as `@URL` or `@Range`.
:::

::::deep[Table of common annotations]
| Annotation | Checks | Note |
| --- | --- | --- |
| `@NotNull` | not `null` | empty string `""` passes |
| `@NotEmpty` | not `null`, length > 0 | `"   "` passes |
| `@NotBlank` | at least one non-whitespace character | use it for typed-in text |
| `@Size(min, max)` | string length, collection size | `null` counts as valid |
| `@Email` | email shape | `a@b` passes; real check is a confirmation email |
| `@Pattern(regexp)` | whole string matches the regex | `null` counts as valid |
| `@Min`, `@Max`, `@Positive` | numbers | |
| `@Past`, `@Future` | dates and times | |

Most constraints treat `null` as valid so you can combine them freely: `@NotBlank @Size(max = 100)`.
::::

`@Valid` (from the spec) tells Spring to validate that parameter and cascade into nested objects. `@Validated` (from Spring) does the same but accepts **groups**, for example an `OnCreate` group that requires a password and an `OnUpdate` group that doesn't.

:::tradeoff[Validate in the browser or on the server]{level=junior}
- **Browser** (`required`, `maxlength`, `type="email"`, JavaScript): instant feedback, saves a round trip. But anyone can switch it off or send the request with `curl`.
- **Server** (Bean Validation): the only check you can trust, and the only place that can check things needing data (is this email taken?).
- Do both: the browser for experience, the server for correctness. Never only the browser.
:::

## 4. BindingResult and parameter order

**Key idea:** a `BindingResult` belongs to the parameter **right before it**. With it, Spring lets the controller handle errors; without it, or in the wrong place, Spring throws and the user gets a 400 error page.

```java
@PostMapping("/register")
String register(@Valid @ModelAttribute("form") RegisterForm form, BindingResult result,
                RedirectAttributes ra) {
    if (result.hasErrors()) return "auth/register";   // re-render: keeps input + errors
    users.save(new AppUser(form.getEmail(), encoder.encode(form.getPassword()),
                           form.getFullName(), Role.USER));
    ra.addFlashAttribute("message", "Signed up, please log in");
    return "redirect:/login";                         // PRG
}
```

On errors the controller returns the **view name**, not a redirect: the `form` object and its `BindingResult` are still in the model, so the view refills the inputs and prints the errors. Redirecting here would lose both.

:::pitfall[A misplaced BindingResult means the handler never runs]{level=mid}
The course gets the order right but doesn't say why. I ran a handler declared as `(@Valid UserForm form, Model model, BindingResult result)`: submitting without a full name **never called the handler**; Spring threw `MethodArgumentNotValidException` and returned **400**. Changing it to `(@Valid UserForm form, BindingResult result)` let the handler run and see 2 errors.

The reason: Spring pairs each `BindingResult` with the model attribute parameter immediately before it. A handler with two form objects (`@ModelAttribute a, BindingResult ra, @ModelAttribute b, BindingResult rb`) follows the same rule.
:::

## 5. Showing errors in the view

**Key idea:** Thymeleaf reads the `BindingResult` through `th:object`, `th:field`, `th:errors` and `#fields`. Field errors go under their input; object-level (global) errors go at the top of the form.

```html
<form th:action="@{/register}" th:object="${form}" method="post">
  <div th:if="${#fields.hasGlobalErrors()}" th:each="e : ${#fields.globalErrors()}" th:text="${e}"></div>

  <input th:field="*{email}" class="form-control" th:errorclass="is-invalid">
  <div class="invalid-feedback" th:errors="*{email}"></div>

  <input type="password" th:field="*{password}" class="form-control" th:errorclass="is-invalid">
  <div class="invalid-feedback" th:errors="*{password}"></div>
  <button>Sign up</button>
</form>
```

- `th:field="*{email}"` generates `id`, `name` and `value` from the object, so after an error the input keeps what was typed. For password inputs Thymeleaf deliberately leaves the value out.
- `th:errorclass="is-invalid"` adds Bootstrap's class when the field has errors; Bootstrap's `invalid-feedback` only shows when it follows an input with `is-invalid`.
- `th:action="@{...}"` with `method="post"` inserts the hidden `_csrf` input when Spring Security is present. A form whose `action` is a raw string misses the token and gets a 403.

::::deep[The JSP equivalent (form:form, form:errors)]
The course uses JSP with Spring's tag library. The same form:

```jsp
<%@ taglib prefix="form" uri="http://www.springframework.org/tags/form" %>
<form:form action="/register" method="post" modelAttribute="form">
  <form:errors cssClass="alert alert-danger" element="div"/>          <%-- global errors --%>
  <form:input path="email" cssClass="form-control" cssErrorClass="form-control is-invalid"/>
  <form:errors path="email" cssClass="invalid-feedback"/>
  <form:password path="password" cssClass="form-control" cssErrorClass="form-control is-invalid"/>
  <form:errors path="password" cssClass="invalid-feedback"/>
  <button>Sign up</button>
</form:form>
```

Mapping: `modelAttribute` ↔ `th:object`, `path` ↔ `th:field`, `form:errors path` ↔ `th:errors`, `cssErrorClass` ↔ `th:errorclass`. `<form:form>` also adds the `_csrf` input. The course's approach of using `<spring:bind>` to read the error state and build the class by hand works, but `cssErrorClass` is shorter. Why Spring Boot leans towards Thymeleaf rather than JSP is in [part 2](/en/posts/spring-mvc-dispatcherservlet-va-view).
::::

## 6. Custom validators: field level and class level

**Key idea:** write an annotation with `@Constraint(validatedBy = ...)` and a `ConstraintValidator` class. Put it on a field to check one value; put it on the class to compare several fields.

The sign-up form needs two rules that don't exist out of the box: the email isn't taken, and both password inputs match. The test `registerShowsFieldAndClassLevelErrors` submits a taken email, a 2-character name, a short password and a wrong confirmation: the page returns 200 with view `auth/register`, errors on all four fields, and the text "Email đã được dùng" (email already used).

```java
@PasswordsMatch                       // class level: sees the whole object
public class RegisterForm {
    @NotBlank @Email @UniqueEmail     // field level: sees one string
    private String email;
    // fullName, password, confirmPassword...
}
```

- **Field level** (`@UniqueEmail`): Spring creates the validator as a bean, so its constructor can take a `UserRepository`.
- **Class level** (`@PasswordsMatch`): by default the error is a global error. Call `addPropertyNode("confirmPassword")` to attach it to the confirmation input so it shows right under it.

::::deep[Full code of both validators]
```java
@Target(ElementType.FIELD) @Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = UniqueEmailValidator.class)
public @interface UniqueEmail {
    String message() default "Email đã được dùng";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

public class UniqueEmailValidator implements ConstraintValidator<UniqueEmail, String> {
    private final UserRepository users;
    public UniqueEmailValidator(UserRepository users) { this.users = users; }  // injected by Spring
    @Override public boolean isValid(String email, ConstraintValidatorContext ctx) {
        return email == null || !users.existsByEmailIgnoreCase(email);        // null is @NotBlank's job
    }
}

@Target(ElementType.TYPE) @Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = PasswordsMatchValidator.class)
public @interface PasswordsMatch {
    String message() default "Mật khẩu nhập lại không khớp";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

public class PasswordsMatchValidator implements ConstraintValidator<PasswordsMatch, RegisterForm> {
    @Override public boolean isValid(RegisterForm f, ConstraintValidatorContext ctx) {
        if (f.getPassword() == null || f.getPassword().equals(f.getConfirmPassword())) return true;
        ctx.disableDefaultConstraintViolation();                 // drop the default global error
        ctx.buildConstraintViolationWithTemplate(ctx.getDefaultConstraintMessageTemplate())
           .addPropertyNode("confirmPassword").addConstraintViolation();
        return false;
    }
}
```

A validator with an injected repository only works when Spring creates it (`LocalValidatorFactoryBean`). If you put `@UniqueEmail` on an **entity**, Hibernate also validates the entity before insert, usually with its own validator factory that doesn't go through Spring, and a constructor that needs arguments breaks. Keep this kind of validator on DTOs.
::::

:::pitfall[@UniqueEmail doesn't replace a unique constraint]{level=mid}
Two people sign up with the same email at the same moment: both validators run `exists` before anyone has inserted, both see "not taken", both rows get saved. The validator only gives a nice message in the normal case.

The `email` column still needs `unique = true` (the lab has it). Catch `DataIntegrityViolationException` on save and turn it into a field error: `result.rejectValue("email", "duplicate", "Email already used")`, then re-render the form. Compare emails case-insensitively in both places (the lab uses `existsByEmailIgnoreCase`; the database should store the `lower()`ed email).
:::

:::tradeoff[Check for a taken email in a validator or in the service]{level=senior}
- **Validator**: the error appears together with the others, and the controller stays short. But validation now hits the database, runs every time the object is validated, and is easy to misuse elsewhere (on an edit form, your own email counts as "taken").
- **Service**: the business rule sits next to the save, is easy to test, and is shared by forms, REST and batch jobs. The controller has to turn the exception into a field error itself.
- In practice: format checks as annotations, data-dependent rules in the service, and the unique constraint as the final guard.
:::

## 7. String length: @Size, varchar(255) and text types

**Key idea:** Hibernate creates a `varchar(255)` column for a `String` by default. The `@Size` limit on the form must match the column length, or a long string passes validation and fails in the database as a 500.

- For a product description of a few thousand characters, the course uses `@Column(columnDefinition = "MEDIUMTEXT")`. It works on MySQL but ties the code to MySQL (H2 in tests and PostgreSQL have no `MEDIUMTEXT`).
- More portable: `@Column(length = 10_000)` and let Hibernate pick the type for the dialect, or `@Lob` (the lab does this). Better still, let migrations (Flyway) own the schema and have the entity just describe it ([ORM and JPA](/en/posts/orm-va-jpa)).
- Put `@Size(max = 10_000)` with the same number on the form DTO. Keep the number in one constant so you change it in one place.

## 8. Lab: user CRUD on the admin page

**Key idea:** a paginated list, an edit page with a form DTO plus an avatar upload, update followed by a redirect with a flash message, delete over POST with CSRF.

Task (paraphrased from the course): an admin page with a user list, user detail, edit (full name, phone, role, avatar) and delete. The course builds each screen in JSP, binds the entity, deletes through a GET link `/admin/user/delete/{id}`, and updates by loading the entity and copying fields by hand.

| Concern | Course | Lab |
| --- | --- | --- |
| Object receiving the form | `User` entity | `UserForm` (no email, no password) |
| After saving | redirect | redirect + flash `message` |
| Delete | GET, or a form with unclear method | `POST /admin/users/{id}/delete` + CSRF |
| List | `findAll()` | `Pageable`, 10 rows per page |
| Not found | `null` → 500 | `NotFoundException` → 404 page |

The test `deleteUserNeedsPostAndAdmin`: `GET .../delete` returns **405**, `POST` without CSRF returns **403**, `POST` with CSRF redirects to `/admin/users` and the user is gone. The test `checkoutFormValidated` shows a record (`CheckoutForm`) works as a form DTO too: a missing receiver name and a bad phone number re-render `cart/checkout` with errors on exactly those fields.

::::deep[Solution: AdminUserController]
```java
@Controller
@RequestMapping("/admin/users")
public class AdminUserController {
    private final UserRepository users; private final FileStorageService storage;
    public AdminUserController(UserRepository users, FileStorageService storage) {
        this.users = users; this.storage = storage;
    }

    @GetMapping
    String list(@PageableDefault(size = 10, sort = "id") Pageable pageable, Model model) {
        model.addAttribute("page", users.findAll(pageable));
        return "admin/users/list";
    }

    @GetMapping("/{id}/edit")
    String edit(@PathVariable Long id, Model model) {
        AppUser u = find(id);
        UserForm f = new UserForm();
        f.setFullName(u.getFullName()); f.setPhone(u.getPhone()); f.setRole(u.getRole());
        model.addAttribute("form", f); model.addAttribute("user", u);
        return "admin/users/edit";
    }

    @PostMapping("/{id}")
    String update(@PathVariable Long id, @Valid @ModelAttribute("form") UserForm form, BindingResult result,
                  @RequestParam(name = "avatar", required = false) MultipartFile avatar,
                  Model model, RedirectAttributes ra) {
        AppUser u = find(id);
        if (result.hasErrors()) { model.addAttribute("user", u); return "admin/users/edit"; }
        u.setFullName(form.getFullName()); u.setPhone(form.getPhone()); u.setRole(form.getRole());
        if (avatar != null && !avatar.isEmpty()) u.setAvatar(storage.store(avatar, "avatar"));
        users.save(u);
        ra.addFlashAttribute("message", "Saved");
        return "redirect:/admin/users";
    }

    @PostMapping("/{id}/delete")
    String delete(@PathVariable Long id, RedirectAttributes ra) {
        users.deleteById(id);
        ra.addFlashAttribute("message", "Deleted");
        return "redirect:/admin/users";
    }

    private AppUser find(Long id) {
        return users.findById(id).orElseThrow(() -> new NotFoundException("user " + id));
    }
}
```

The delete button in the list is a tiny form; `th:action` inserts the CSRF token:

```html
<form th:action="@{/admin/users/{id}/delete(id=${u.id})}" method="post"
      onsubmit="return confirm('Delete this user?')"><button>Delete</button></form>
```

The avatar upload in this form is explained in [part 6](/en/posts/upload-file-spring-mvc).
::::

:::pitfall[save() with an id from the form is an upsert that wipes columns not on the form]{level=mid}
Spring Data's `save()`: an entity without an id is `persist`ed (insert), one with an id is `merge`d (its **whole** state is copied onto the database row). Bind the entity with a hidden `id` input and call `save()`, and every field that isn't on the form (password, created date) becomes `null`. Change the hidden id and you edit another user.

Do what the lab does: take the id from the path, `findById`, copy each field from the DTO onto the loaded entity. Inside a `@Transactional` method, dirty checking writes the changes without calling `save()`.
:::

:::pitfall[Deleting through a GET link]{level=junior}
A link like `<a href="/admin/user/delete/5">` is a GET with a side effect. Browser prefetching, crawlers, or an `<img src=...>` on a hostile page can all trigger it, and CSRF tokens don't protect GET. State-changing actions use POST (or DELETE via JavaScript), carry a CSRF token, and ask for confirmation in the UI.
:::

**PRG** (Post/Redirect/Get): after a successful POST, return `redirect:` so the browser GETs the next page. Pressing F5 then reloads that GET, not the form submission. A flash attribute is data that survives exactly one redirect: Spring keeps it in the session, puts it into the next request's model, and removes it.

What a senior would add: move the update logic into a `@Transactional` service (the controller only reads the form and picks a view); stop an admin from demoting themselves or deleting the last admin; soft delete instead of hard delete once a user has orders ([deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan)); remove the old avatar file after commit.

What ran: the tests mentioned above (23/23 in `ShopTests`), plus three separate experiments on `BindingResult` order, `typeMismatch` errors and `setAllowedFields` with constructor binding, on Spring Boot 3.5.9, JDK 21, H2. Not run: the JSP version and `messages.properties`.

## Remember

- Can you walk through the steps from a `name=value` string to a validated object, and tell a binding error from a validation error?
- Can you explain why a form DTO is safer than the entity plus `setAllowedFields`?
- Do you know where `BindingResult` must go and what happens without it?
- Can you write a class-level validator that attaches its error to one specific field?
- Do you know why you still need a unique constraint despite `@UniqueEmail`, and why you redirect after a POST?

## Interview questions

### Junior

:::interview[How do Bean Validation and Hibernate Validator differ?]{level=junior}
**Bean Validation (Jakarta Validation) is the spec with the annotations and API; Hibernate Validator is its reference implementation.**

Your code imports `jakarta.validation.*`; at runtime Hibernate Validator does the checking. In Spring Boot, `spring-boot-starter-validation` brings it in with a managed version.
:::

:::interview[What's the difference between @NotNull, @NotEmpty and @NotBlank?]{level=junior}
**`@NotNull` only rejects `null`; `@NotEmpty` also rejects empty strings or collections; `@NotBlank` also rejects whitespace-only strings.**

Typed-in text uses `@NotBlank`. Note that `@Size`, `@Pattern` and `@Email` treat `null` as valid, so they're usually combined with a "not" constraint.
:::

:::interview[Why redirect after a successful form submission instead of returning a view?]{level=junior}
**So that F5 doesn't resend the POST (two orders, two users); that's the Post/Redirect/Get pattern.**

The "saved" message travels as a flash attribute that lives for one redirect. On validation errors it's the opposite: return the view directly to keep the input and errors.
:::

### Mid

:::interview[What happens if you drop the BindingResult from a handler with @Valid @ModelAttribute?]{level=mid}
**The handler doesn't run; Spring throws `MethodArgumentNotValidException` (a kind of `BindException`) and returns 400 by default.**

`BindingResult` has to come right after the parameter it belongs to. With it, the controller decides: re-render the form with errors. In REST you usually let the exception escape and a `@ControllerAdvice` turns it into a JSON error.
:::

:::interview[What is mass assignment and how do you prevent it in Spring MVC?]{level=mid}
**It's when the app binds every request parameter onto an object and saves it, so a client can change fields that aren't on the form, like `role` or `id`; prevent it with a form DTO holding only the allowed fields.**

`@InitBinder` with `setAllowedFields` is a secondary layer: in my test it didn't block parameters passed through constructor binding (Spring 6.1+). Copy from DTO to entity in explicit code and check permissions in the service.
:::

:::interview[How do you write a validator that checks two fields match and shows the error under the right input?]{level=mid}
**Write a class-level constraint (`@Target(TYPE)`); in `isValid`, disable the default violation and build a new one with `addPropertyNode("confirmPassword")`.**

Without the property node the error is global and can only be shown at the top of the form. A field-level validator can't do this because it only sees one value.
:::

:::interview[How do @Valid and @Validated differ?]{level=mid}
**`@Valid` is from the spec and validates the object, cascading into nested objects; Spring's `@Validated` also takes validation groups, and on a class it enables method validation.**

Group example: creating a user requires a password, editing doesn't. Many teams avoid groups because they're hard to read, and use two separate DTOs for create and update instead.
:::

### Senior

:::interview[You already have a validator that checks for duplicate emails. Do you still need a unique constraint?]{level=senior}
**Yes. The validator reads before it writes, so two concurrent requests both see "not taken" and both insert; only a unique constraint in the database stops that.**

Catch `DataIntegrityViolationException` (or check the constraint name) and turn it into a field error. The validator is still useful for the normal case because its message shows up alongside the other errors. Normalise emails to lower case before comparing in both layers.
:::

:::interview[Review this: @PostMapping update(@ModelAttribute User user) { repo.save(user); }. What do you say?]{level=senior}
**Three problems: mass assignment (the client changes `role`, `id`), `save` is a merge so columns not on the form become `null`, and there's no validation or permission check.**

Fix: a `UserForm` with `@Valid` + `BindingResult`, the id from the path, `findById` and field-by-field copying inside a `@Transactional` service, a check that the caller may edit that user, then a redirect with a flash message.
:::

## Useful phrases for interviews

- "Data binding turns request parameters into a typed form object; a type mismatch is a binding error, not a validation error."
- "Binding the entity directly opens the door to mass assignment, so each screen gets its own form object."
- "In my test, setAllowedFields didn't stop constructor binding, so I don't rely on it as the main defence."
- "Hibernate Validator is the reference implementation of Bean Validation, and the Boot starter manages its version."
- "BindingResult has to follow the validated parameter, otherwise Spring throws and returns a 400."
- "Without a property node, a class-level constraint shows up as a global error."
- "The validator gives a friendly message, but only the unique constraint is safe under concurrency."
- "save() is effectively an upsert: persist when new, merge otherwise, and merge copies every field."
- "Post/Redirect/Get stops the browser from resubmitting the form on refresh, and the message travels as a flash attribute."

---

Notes based on Hỏi Dân IT course material, rewritten and extended in my own words.
