---
title: "Spring MVC: the path of a request through DispatcherServlet, and when you still need views"
description: "Every request into Spring MVC passes the same point: filters, DispatcherServlet, HandlerMapping, HandlerAdapter, argument resolvers, then an HttpMessageConverter to JSON or a ViewResolver to HTML. Which step produces 404, 405, 400 and 403, why @EnableWebMvc turns off Boot's auto-configuration, when server-side rendering still fits (Thymeleaf, JSP, PRG), and the \"//\" trap with Spring Security, with experiments that were actually run."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [spring-mvc, dispatcherservlet, thymeleaf, jsp, server-side-rendering]
---

> **Spring MVC end to end** series: **1. DispatcherServlet and views** · [2. Cart and checkout](/en/posts/gio-hang-va-dat-hang-spring) · [3. Pagination and dynamic filters](/en/posts/phan-trang-va-loc-dong-jpa-specification)

:::summary
```mermaid
flowchart LR
  R["Request"] --> F["Filter<br/>401 / 403"] --> D["DispatcherServlet"]
  D --> M["HandlerMapping<br/>404 / 405"]
  M --> A["Argument resolver<br/>400"]
  A --> C["Controller"]
  C --> J["JSON or view name"]
```

- Every request enters the **DispatcherServlet**: `HandlerMapping` finds the handler, `HandlerAdapter` calls the controller, the result becomes JSON or HTML.
- The URL → method table is built **once at startup**; a duplicate mapping stops the app from starting.
- Each step has its own error codes: filter 401/403, mapping 404/405, binding 400, converter 406/415.
- `@RestController` writes objects as JSON; `@Controller` returns a **view name**, needed only for server-rendered HTML.
- In Spring Boot **don't add `@EnableWebMvc`**: MVC auto-config turns off and static files return 404.

**Read on if:** you hit a puzzling 404 or 405, or must keep an old Thymeleaf/JSP admin page alive.
:::

::::sheet
### MVC in Spring
The **controller** takes the request and picks a view; the **Model** is the data handed to the view, not database tables; the **View** renders HTML from it.

| Part | Job |
| --- | --- |
| Controller | Read params, call service, pick view |
| Model | Name → value map for the view |
| View | Template that renders HTML |

### A request's journey
Filters (including Spring Security) run first, then the **DispatcherServlet** orchestrates. The URL → method table is built **once at startup**; each request just looks it up.

```mermaid
flowchart TD
  A["Filters, Spring Security"] --> B["DispatcherServlet"]
  B --> C["HandlerMapping: URL to handler"]
  C --> D["HandlerAdapter calls controller"]
  D --> E{"Return type?"}
  E -->|"view name"| F["ViewResolver, render HTML"]
  E -->|"@ResponseBody"| G["HttpMessageConverter to JSON"]
```

### Controller or RestController
`@Controller` returns a **view name** to render HTML on the server; `@RestController` = `@Controller` + `@ResponseBody`, writing objects as **JSON**.

```java
@GetMapping("/products")
String list(Pageable p, Model model) {
  model.addAttribute("page",
      service.search(p));
  return "products/list";  // view name
}
```

### Redirect, forward and PRG
`forward:` hands off inside the server, the browser never knows; `redirect:` returns 302 so the browser sends a new GET. After a successful POST, always redirect: **PRG**.

- F5 after PRG resends only the GET, not the form
- Form errors: don't redirect, return the view with input kept
- A flash attribute survives exactly one redirect
- Delete or edit via POST with CSRF, never a GET link

### Thymeleaf, JSP and static files
With Boot, pick **Thymeleaf**: works in a jar, preconfigured. JSP only works when packaged as a **war**. Files under `static/` are served out of the box.

| | Thymeleaf | JSP |
| --- | --- | --- |
| Packaging | jar or war | war only |
| Rendering | straight into the response | forward to the JSP servlet |
| Opened in a browser | valid HTML | all `<c:...>` tags |

### Remember
- DispatcherServlet is the receptionist: look up, hand off, return.
- In Boot, skip `@EnableWebMvc`; just `implements WebMvcConfigurer`.
- View names never start with `/`.
- Security 6 checks FORWARD too: permit `dispatcherTypeMatchers(FORWARD, ERROR)`.
### Interview points
- `redirect:` vs `forward:`? → Browser sends a new request vs a server-side handoff.
- What does PRG solve? → F5 after a POST doesn't resubmit the form.
- Why avoid `@EnableWebMvc` in Boot? → It disables MVC auto-config; static files 404.
### Common mistakes
- View name `"/auth/login"`: JSP hits the `//` firewall, Thymeleaf 500s in a jar.
- JSP in a jar: works in the IDE, breaks once deployed.
- Mixing up the MVC Model with database entities.
::::

## 1. The problem

A PR adds `@EnableWebMvc` to `WebConfig` "to keep CORS config tidy". Tests pass. After deploy, `GET /css/app.css` goes from **200 to 404**, the admin pages lose their styles, and `spring.mvc.*` properties stop working.

## 2. Key idea

Every web framework has a **front controller**: one entry point that takes every request, looks up the route table, builds arguments, calls the handler and turns the result into a response. An error carries the code of the step where it happened.

| Step | Fails when | Code |
| --- | --- | --- |
| Filter (Spring Security) | not logged in, no permission, no CSRF token | 401, 403 |
| HandlerMapping | no route; route exists but wrong method | 404, 405 |
| Argument resolver | broken JSON, wrong type, `@Valid` fails | 400 |
| Message converter | client asks for an unsupported type; sends an unreadable one | 406, 415 |
| Controller, service | uncaught exception | 500 (or a code from `@ControllerAdvice`) |

### 2.1 Which layer, which rendering?

| Choice | Use when | Don't use when |
| --- | --- | --- |
| `@RestController` + SPA/mobile | many clients, highly interactive UI | a small admin area, one backend team |
| `@Controller` + Thymeleaf | admin pages, small shops, no frontend team | APIs for mobile or partners |
| `implements WebMvcConfigurer` | adding CORS, interceptors, resource handlers | |
| `@EnableWebMvc` | Spring without Boot, configuring everything yourself | a Spring Boot app |
| Filter | logging, trace ids, authentication for every request | you need to know which controller handles it |
| `HandlerInterceptor` | you need the chosen handler (per-endpoint timing) | replacing Spring Security |

### 2.2 Views: what usually goes wrong?

- The controller returns a **logical name** (`"admin/users/list"`); the ViewResolver adds prefix and suffix. View names **don't start with `/`**.
- After a POST that changes data, always `redirect:` (**Post/Redirect/Get**). On form errors, return the view instead.
- Never delete or edit via GET: CSRF protection doesn't check GET.
- **JSP only works when packaged as a war**; new projects use Thymeleaf.

## 3. In Java

```java
@RestController                                   // = @Controller + @ResponseBody
@RequestMapping("/api/products")
class ProductApi {
    @GetMapping
    Page<ProductDto> list(Pageable pageable) { return service.search(pageable); } // -> JSON
}

@Controller
@RequestMapping("/admin/users")
class AdminUserController {
    @PostMapping("/{id}/delete")                   // POST, not GET
    String delete(@PathVariable Long id, RedirectAttributes ra) {
        users.deleteById(id);
        ra.addFlashAttribute("message", "Deleted"); // survives exactly one redirect
        return "redirect:/admin/users";             // 302 -> GET /admin/users
    }
}
// GET /admin/users/7/delete -> 405; POST without CSRF -> 403
```

Other languages: Express has middleware then a router; Go has `http.ServeMux` with middleware wrapping handlers; NestJS has controllers, interceptors and exception filters.

::::deep[The "//" trap with JSP and Spring Security 6+]
View name `"/auth/login"` + prefix `/WEB-INF/view/` becomes `/WEB-INF/view//auth/login.jsp`. JSP renders through an internal **forward**, and since Security 6 `authorizeHttpRequests` checks FORWARD and ERROR too.

- Forward not permitted: the login page redirects in a loop.
- Permitted, but the name starts with `/`: `StrictHttpFirewall` sees `//` and returns **400**.

```java
http.authorizeHttpRequests(a -> a
    .dispatcherTypeMatchers(DispatcherType.FORWARD, DispatcherType.ERROR).permitAll()
    .requestMatchers("/", "/login", "/css/**").permitAll()
    .anyRequest().authenticated());
```

Plus rename the view to `"auth/login"`.
::::

## 4. Working with AI

**Give the AI:** controllers and DTOs following repo conventions, MockMvc tests for each 400/404/405, translating JSP to Thymeleaf.

**Check in AI-written code:**

- [ ] No `@EnableWebMvc` in a Boot app: `grep -r EnableWebMvc src/`.
- [ ] No hand-declared `ViewResolver` bean when Boot already has one.
- [ ] View names don't start with `/`.
- [ ] POSTs end in `redirect:`; deletes and edits never go through GET.
- [ ] CI has a smoke test that runs the real jar and fetches a static file.

## 5. Exercises

### Exercise 1: "Login page permitted"

A JSP + Spring Security 6 app; the login page redirects in a loop. The AI changes this and says "login page permitted":

```java
@GetMapping("/login") String login() { return "/auth/login"; }

http.authorizeHttpRequests(a -> a
    .requestMatchers("/login", "/css/**").permitAll()
    .anyRequest().authenticated());
```

Is it fixed? How do you fix it?

::::deep[Solution to Exercise 1]
Two bugs remain. The **forward** to `/WEB-INF/view/...login.jsp` doesn't match `/login`, falls into `anyRequest().authenticated()`, and loops. Add `dispatcherTypeMatchers(FORWARD, ERROR).permitAll()`.

Then `"/auth/login"` produces `//` and the firewall returns 400. Rename it to `"auth/login"`. Test: MockMvc `get("/login")` expecting `isOk()` and `forwardedUrl("/WEB-INF/view/auth/login.jsp")`, plus a smoke test on the real war.
::::

### Exercise 2: An admin page for 5 people

You need an internal admin page: order list, status edits. The team has 2 backend developers and no frontend. The AI offers (A) `@Controller` + Thymeleaf in the existing service; (B) a new React SPA calling a REST API. Pick one and say what would change your choice.

::::deep[Solution to Exercise 2]
Pick **A**: one codebase, one deploy, security via session cookie + the CSRF token Thymeleaf inserts, no CORS or token storage.

Switch to **B** when a mobile app or partners need the same API, the UI gets highly interactive (drag and drop, realtime), or a dedicated frontend team appears.
::::

## Summary

- Filter → DispatcherServlet → HandlerMapping → HandlerAdapter → controller → JSON or view.
- 401/403 from filters, 404/405 from mapping, 400 from binding, 406/415 from converters.
- Boot apps: `WebMvcConfigurer`, never `@EnableWebMvc`.
- Redirect after POST; delete with POST.
- JSP needs a war; new projects use Thymeleaf.

Read more: [Cart and checkout](/en/posts/gio-hang-va-dat-hang-spring).

## Useful phrases for interviews

- "DispatcherServlet is a front controller: it delegates to a handler mapping, a handler adapter and a view resolver."
- "The handler mapping table is built once at startup, so an ambiguous mapping fails fast."
- "A controller returns a logical view name; the view resolver adds the prefix and suffix."
- "After a successful POST I redirect and pass the message as a flash attribute."
- "Deleting through a GET link is unsafe; I use a POST form with the CSRF token."
- "In a Boot app I implement WebMvcConfigurer but never add @EnableWebMvc."
- "JSPs need war packaging, so for new projects I go with Thymeleaf."
- "Spring Security 6 authorizes forward dispatches, so I permit FORWARD and ERROR explicitly."
- "A leading slash in a view name can work in the IDE and break inside the fat jar."
