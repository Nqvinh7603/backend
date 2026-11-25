---
title: "Spring MVC: DispatcherServlet, controllers and views"
description: "How a request travels through DispatcherServlet (HandlerMapping, HandlerAdapter, argument resolvers, ViewResolver), @Controller versus @RestController, the Model and view names, redirect, forward and PRG, Thymeleaf versus JSP, static files, why @EnableWebMvc turns off Boot's auto-configuration, and the \"//\" trap with Spring Security 6, with experiments that were actually run."
date: 2026-11-18
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [spring-mvc, dispatcherservlet, thymeleaf, jsp, server-side-rendering]
---

> **Spring MVC end to end** series: **1. DispatcherServlet and views** · [2. Cart and checkout](/en/posts/gio-hang-va-dat-hang-spring) · [3. Pagination and dynamic filters](/en/posts/phan-trang-va-loc-dong-jpa-specification)

Which parts of Spring does a request to `/products` pass through before it becomes an HTML page? This post follows that path, then the everyday decisions: view or JSON, redirect or forward, Thymeleaf or JSP. Experiments run on Spring Boot 3.5.

:::summary
- Every request enters **DispatcherServlet**: a `HandlerMapping` finds the handler, a `HandlerAdapter` calls the controller, a `ViewResolver` turns the view name into a page.
- The URL → method table is built **once at startup**; each request is just a lookup.
- `@Controller` returns a **view name** (HTML rendered on the server); `@RestController` writes the **object as JSON**.
- After a successful POST, **redirect** (PRG); a flash attribute carries the message across.
- In Spring Boot, **don't add `@EnableWebMvc`**: MVC auto-configuration switches off, static files return 404.
- Trap #1: view names starting with `/`: JSP + Security 6 gets `//` blocked by the firewall, Thymeleaf fails with 500 in the fat jar.

**Picture it:** DispatcherServlet is a hotel receptionist: they don't clean rooms or cook, they look up which department handles the request, pass it on, and hand the result back to the guest.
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

## 1. MVC in Spring: who does what

**Key idea:** the "Model" in Spring MVC is the data the controller hands to the view, not the database tables.

| Part | In the lab project | Job |
| --- | --- | --- |
| Controller | `ProductController`, `AdminUserController` | read parameters, call services, pick a view |
| Model | `Model` (a name → value map) | data for the view: `page`, `form`, `message` |
| View | `templates/products/list.html` | produce HTML from the model |
| Service, repository | `ProductService`, `ProductRepository` | business logic, queries (not part of MVC) |

Entities are the **domain** model; MVC's Model is data **for the view**. Rendering entities directly or binding forms straight onto entities is where lazy-loading errors and mass assignment come from.

::::deep[Why split three parts]
MVC (Model, View, Controller) separates three jobs so each can change without dragging the others. Controllers are created and injected like any other bean; that mechanism is in [IoC and DI](/en/posts/ioc-va-dependency-injection).
::::

## 2. The path of a request

**Key idea:** filters (Spring Security included) run first; DispatcherServlet handles nothing itself, it coordinates "strategies", each a replaceable interface.

```mermaid
flowchart TD
  A[Browser: GET /products?page=2] --> B[Tomcat: filter chain, incl. Spring Security]
  B --> C[DispatcherServlet]
  C --> D[HandlerMapping: URL + HTTP method to handler]
  D --> E[HandlerAdapter: invoke controller method]
  E --> F[Argument resolvers: build Pageable, Model, @PathVariable]
  F --> G[Controller calls service, returns view name products/list]
  G --> H[Return value handler]
  H -->|@Controller returns String| I[ViewResolver: view name to View]
  I --> J[View renders HTML into the response]
  H -->|@ResponseBody| K[HttpMessageConverter: object to JSON]
```

| # | Step | Main job |
| --- | --- | --- |
| 1 | Filters | Spring Security blocks unauthenticated or CSRF-less requests before any controller |
| 2 | HandlerMapping | No match: 404; matching URL, wrong method: 405 |
| 3 | HandlerAdapter | `RequestMappingHandlerAdapter` calls annotated methods |
| 4 | Argument resolvers | Build `Pageable`, `@AuthenticationPrincipal`, `Model` |
| 5 | Return value handlers | `String` is a view name; `@ResponseBody` goes through Jackson into JSON |
| 6 | ViewResolver, View | `"products/list"` → `classpath:/templates/products/list.html` |

:::til[The mapping table is built once at startup]{level=mid}
Spring doesn't scan controllers per request: the URL → method table is built once, so two methods with the same URL stop the app from **starting** (`Ambiguous mapping`).
:::

::::deep[Step details and the strategies printed for real]
- HandlerMapping: `RequestMappingHandlerMapping` holds the table of `@GetMapping`/`@PostMapping`; e.g. GET on a `@PostMapping` is 405. The lab's table holds 18 handler methods.
- `@PageableDefault Pageable` reads `page`, `size`, `sort`; `@AuthenticationPrincipal` gives the logged-in user; `Model` is an empty map for the controller to fill. A `@ResponseBody` object goes through an `HttpMessageConverter`.
- Exceptions thrown in steps 3–5 go through `HandlerExceptionResolver`, where your `@ControllerAdvice` catches them; see [error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot). The lab's `GlobalErrors` renders `error/page` with status 404, 400 or 409.

**DispatcherServlet's strategies in the lab, printed for real.** A small test printed the `HandlerMapping` and `ViewResolver` beans in the lab's context (Spring Boot 3.5.9 with Thymeleaf):

```text
HandlerMapping:
  requestMappingHandlerMapping        RequestMappingHandlerMapping   # @GetMapping, @PostMapping...
  welcomePageHandlerMapping           WelcomePageHandlerMapping      # index.html for "/"
  beanNameHandlerMapping              BeanNameUrlHandlerMapping
  routerFunctionMapping               RouterFunctionMapping          # functional style
  resourceHandlerMapping              SimpleUrlHandlerMapping        # /css/**, /files/**
ViewResolver:
  viewResolver                        ContentNegotiatingViewResolver # picks among the ones below
  thymeleafViewResolver               ThymeleafViewResolver
  beanNameViewResolver                BeanNameViewResolver
  defaultViewResolver                 InternalResourceViewResolver   # JSP, prefix/suffix from spring.mvc.view.*
```

DispatcherServlet tries each HandlerMapping in order and the first one returning a handler wins. So a `@GetMapping("/css/app.css")` in a controller hides the static file at the same path.

`ContentNegotiatingViewResolver` asks the other resolvers and picks the view matching the `Accept` header. Thymeleaf comes before `InternalResourceViewResolver`, so mixing Thymeleaf and JSP in one app makes it hard to predict which view wins: pick one.
::::

## 3. @Controller or @RestController

**Key idea:** same DispatcherServlet, different last step: `@Controller` returns a view name (server-side rendering, SSR); `@RestController` = `@Controller` + `@ResponseBody` and writes data (usually JSON).

```java
@Controller
class ProductController {
    @GetMapping({"/", "/products"})
    String list(@ModelAttribute("filter") ProductFilter filter,
                @PageableDefault(size = 12, sort = "id") Pageable pageable, Model model) {
        model.addAttribute("page", service.search(filter, safeSort(pageable)));
        return "products/list";                   // a view name, not content
    }
}

@RestController
@RequestMapping("/api/products")
class ProductApi {
    @GetMapping
    Page<ProductDto> list(Pageable pageable) { ... }   // object becomes JSON
}
```

Both styles can live in one app, usually split by an `/api/**` prefix and two `SecurityFilterChain`s (form login for pages, tokens for the API).

:::tradeoff[Server-side rendering or an SPA calling a REST API]{level=mid}
| | SSR (MVC + Thymeleaf) | SPA + REST |
| --- | --- | --- |
| Fits | Internal admin tools, small shops, small teams | A mobile app, a highly interactive UI |
| Gain | One codebase, SEO out of the box, simple security | Smooth UI, separate teams, reusable API |
| Cost | Rich interactions need extra JS | Two codebases, CORS, token storage |
:::

::::deep[SSR and SPA in detail, related posts]
- SSR: one deployment, fast first paint, security via session cookie + CSRF token in forms. The cost: every action reloads the page, the backend is hard to reuse for mobile.
- SPA: separate frontend and backend teams; SEO needs frontend-side SSR.
- Hybrids are fine: SSR pages plus a few JSON endpoints for AJAX (like an "add to cart" button).
- The traditional web model versus Web APIs is in [web and REST APIs](/en/posts/web-va-rest-api); REST design in [REST API design with Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot).
::::

## 4. Model, view names and ViewResolver

**Key idea:** the controller returns a logical name such as `"admin/users/list"`; the ViewResolver adds a prefix and suffix to find the file, so the controller doesn't know whether the view is Thymeleaf or JSP.

| Return type | Meaning |
| --- | --- |
| `String` | a view name (or `redirect:`, `forward:`) |
| `ModelAndView` | view name and model in one object (older style, still fine) |
| `void` | view name derived from the URL; hard to read, avoid |
| object + `@ResponseBody` | written straight into the body, no view |

Thymeleaf: Boot presets the prefix `classpath:/templates/` and the suffix `.html`. JSP: two lines are enough, Boot creates an `InternalResourceViewResolver`:

```properties
spring.mvc.view.prefix=/WEB-INF/view/
spring.mvc.view.suffix=.jsp
```

View names **don't start with `/`** and mirror the folder tree (`admin/users/edit` → `templates/admin/users/edit.html`); section 8 shows why.

::::deep[Model, ModelMap, ModelAndView]
`Model`, `ModelMap` and `ModelAndView` differ only in how you write them; they all end up in one map, and a `Model` parameter is the tidiest. No hand-written `ViewResolver` bean is needed for JSP.
::::

## 5. redirect:, forward: and PRG

**Key idea:** `forward:` hands over **inside the server**, the browser never knows; `redirect:` returns 302 so the **browser** sends a new GET. After a POST that changes data, always redirect: Post/Redirect/Get (PRG).

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    B->>S: POST /admin/users/7 (edit user form)
    S->>S: save, add flash "Saved"
    S-->>B: 302 Location /admin/users
    B->>S: GET /admin/users
    S-->>B: 200 list page + "Saved"
    Note over B: F5 only repeats the GET, not the form
```

When the form has errors, do **not** redirect; render the view again to keep the input and errors:

```java
@PostMapping("/{id}")
String update(@PathVariable Long id, @Valid @ModelAttribute("form") UserForm form, BindingResult result,
              Model model, RedirectAttributes ra) {
    if (result.hasErrors()) { model.addAttribute("user", find(id)); return "admin/users/edit"; }
    // ... save
    ra.addFlashAttribute("message", "Saved");
    return "redirect:/admin/users";
}
```

:::til[A flash attribute lives for exactly one redirect]{level=mid}
`addFlashAttribute` parks the value in the session for the next GET only; `addAttribute` puts it **in the URL**, visible and logged.
:::

:::pitfall[Deleting or changing data through a GET link]{level=mid}
CSRF tokens aren't checked on GET, so an `<img src="/admin/users/7/delete">` on another site is enough to delete data. Use `@PostMapping("/{id}/delete")` inside a `<form method="post">`.
:::

::::deep[PRG, flash attributes and deleting via POST]
- Without PRG, F5 after placing an order resubmits the form and may create a second order. The server still has to reject duplicates ([part 2](/en/posts/gio-hang-va-dat-hang-spring)); PRG only removes the browser-side accident.
- The model only lives for one request, so it is lost on redirect. Flash (`RedirectAttributes.addFlashAttribute`): the next GET moves the value into the model and deletes it. `addAttribute` gives `?message=...` in the address bar. Flash attributes need a session, so they don't work for stateless APIs.
- GET must be safe: browsers prefetch links, crawlers follow them. Thymeleaf inserts the CSRF token into forms. The lab's test confirms it: GET returns 405, POST without the token returns 403, only POST with the token deletes.
::::

## 6. Thymeleaf or JSP

**Key idea:** with Spring Boot choose Thymeleaf: it runs inside a jar and is preconfigured; JSP only works with war packaging.

| | Thymeleaf | JSP + JSTL |
| --- | --- | --- |
| Location | `src/main/resources/templates/` | `src/main/webapp/WEB-INF/view/` |
| Packaging | jar or war | **war only** (or running from the IDE) |
| Libraries | `spring-boot-starter-thymeleaf` | `tomcat-embed-jasper`, JSTL API + implementation |
| Open the file in a browser | valid HTML (natural templates) | no, full of `<c:...>` tags |
| Rendering | straight into the response | a **forward** to the JSP servlet |

The last row is the root of the section 8 trap: a JSP renders through an internal forward, which passes the filter chain again.

:::pitfall[JSP inside a standalone jar]{level=mid}
The IDE reads `src/main/webapp` directly so it works; in a jar JSPs don't, and the failure only shows on deployment. Use `<packaging>war</packaging>` or Thymeleaf.
:::

:::pitfall[Adding @EnableWebMvc to a Spring Boot application]{level=mid}
`@EnableWebMvc` makes `WebMvcAutoConfiguration` back off; on the lab `GET /css/app.css` went from **200 to 404**. Just implement `WebMvcConfigurer`.
:::

::::deep[JSP, JSTL and @EnableWebMvc in detail]
- The Boot docs list JSP as a limitation: with jar packaging the embedded container can't find a `webapp` folder inside the jar. A war still runs with `java -jar`, as in the experiment in section 8. New projects: use Thymeleaf.
- A view engine is a tool that produces HTML from a template plus data.
- Many tutorials create a configuration class with `@EnableWebMvc` plus an `InternalResourceViewResolver` bean. In Boot, `@EnableWebMvc` means "I'll configure MVC myself from scratch". You lose serving files from `classpath:/static`, the `spring.mvc.*` properties, and Boot's default converters and formatters.
- Experiment adding `@EnableWebMvc` to `WebConfig`: Thymeleaf pages and `Pageable` kept working (they have their own auto-configuration), which makes the breakage easy to miss. Add configuration with `implements WebMvcConfigurer` in a `@Configuration` class.

**Setting up JSP properly on Spring Boot 3, and JSTL with the Jakarta namespace.** Dependencies (no versions, Boot manages all three):

```xml
<packaging>war</packaging>
...
<dependency>
  <groupId>org.apache.tomcat.embed</groupId>
  <artifactId>tomcat-embed-jasper</artifactId>
</dependency>
<dependency>
  <groupId>jakarta.servlet.jsp.jstl</groupId>
  <artifactId>jakarta.servlet.jsp.jstl-api</artifactId>
</dependency>
<dependency>
  <groupId>org.glassfish.web</groupId>
  <artifactId>jakarta.servlet.jsp.jstl</artifactId>
</dependency>
```

At the top of a JSP, use the new JSTL 3 URIs (the `jakarta.tags.*` namespace). The old URI `http://java.sun.com/jsp/jstl/core` is still accepted for compatibility, but new code should use the new names:

```jsp
<%@ page contentType="text/html" pageEncoding="UTF-8" %>
<%@ taglib prefix="c"    uri="jakarta.tags.core" %>
<%@ taglib prefix="fmt"  uri="jakarta.tags.fmt" %>
<%@ taglib prefix="form" uri="http://www.springframework.org/tags/form" %>

<c:forEach var="p" items="${page.content}">
  <p>${p.name}: <fmt:formatNumber value="${p.price}" type="number" maxFractionDigits="0"/> đ</p>
</c:forEach>
```

`${p.name}` in a JSP **does not escape HTML**: a product name containing `<script>` will run (XSS). Use `<c:out value="${p.name}"/>`. Thymeleaf's `th:text` escapes by default. XSS is covered in [web attacks](/en/posts/tan-cong-web-va-owasp-top-10).

Currency formatting: `type="currency"` depends on the locale and the JDK. In the experiment with `<fmt:setLocale value="vi_VN"/>` the output was `₫25,000,000`, not the expected `25.000.000 ₫`. Formatting the number explicitly as above and appending "đ" yourself is more predictable; Thymeleaf has `#numbers.formatDecimal(p.price, 0, 'POINT', 0, 'COMMA')`.
::::

## 7. Static files and WebMvcConfigurer

**Key idea:** Boot already serves every file in `classpath:/static/` at the URL root; for another location (such as uploads outside the jar), add a resource handler.

`src/main/resources/static/css/app.css` → `GET /css/app.css`, no controller needed. The lab adds exactly one handler for uploaded files and keeps the auto-configuration:

```java
@Configuration
@EnableConfigurationProperties(StorageProperties.class)
public class WebConfig implements WebMvcConfigurer {       // no @EnableWebMvc
    private final StorageProperties props;
    public WebConfig(StorageProperties props) { this.props = props; }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/files/**")
                .addResourceLocations(props.dir().toAbsolutePath().toUri().toString());
    }
}
```

::::deep[Other static folders, frontend libraries and caching]
- Boot also serves `public/`, `resources/`, `META-INF/resources/`.
- Many tutorials keep CSS in `src/main/webapp/resources/`, so they have to declare a `/css/**` handler; put the files in `static/` and you don't.
- Bootstrap, jQuery: a CDN with `integrity`, or WebJars so Maven manages the version.
- Long caching: `spring.web.resources.cache.cachecontrol.max-age=365d` with `spring.web.resources.chain.strategy.content.enabled=true` (URLs carry a content hash).
::::

## 8. The "//" trap with Spring Security 6

**Key idea:** the view name `"/auth/login"` + the prefix `/WEB-INF/view/` becomes `/WEB-INF/view//auth/login.jsp`; the forward passes through Security, and `StrictHttpFirewall` sees `//` and rejects it.

| Half of the mechanism | Why |
| --- | --- |
| The firewall | `StrictHttpFirewall` blocks `//`, `..`, `;` because they are used to sneak past authorization rules |
| Security 6 checks forwards | `authorizeHttpRequests` applies to **every dispatcher type**, FORWARD and ERROR included; version 5 only checked the original request |

Experiment (Spring Boot 3.5.9, Security 6.5.7, war started with `java -jar`): `/a` returns `"/auth/login"`, `/b` returns `"auth/login"`, both `permitAll()`.

| Configuration | `/a` (leading `/`) | `/b` (no leading `/`) |
| --- | --- | --- |
| FORWARD not permitted | 302 to `/login` | **302 to `/login`** |
| `dispatcherTypeMatchers(FORWARD, ERROR).permitAll()` | **400**, log: `RequestRejectedException: ... potentially malicious String "//"` | **200**, page renders |

Dropping the `/` alone is **not enough**: the forward to `/WEB-INF/view/auth/login.jsp` falls into `anyRequest().authenticated()`. You need both:

```java
http.authorizeHttpRequests(a -> a
    .dispatcherTypeMatchers(DispatcherType.FORWARD, DispatcherType.ERROR).permitAll()
    .requestMatchers("/", "/login", "/register", "/css/**").permitAll()
    .anyRequest().authenticated());
```

:::pitfall[View names starting with "/" when Spring Security 6 is on]{level=mid}
Thymeleaf doesn't forward but has its own trap: `"/auth/login"` works from the IDE, the `java -jar` fat jar returns **500**. View names are always relative to the prefix.
:::

::::deep[Why permitting FORWARD is safe, and the Thymeleaf trap measured]
Permitting FORWARD is safe because only server code can create a forward; the original request was already checked on the first pass. The usual explanation "an extra slash, and it worked before Security" has the right symptom but misses the two halves above.

Experiment on the lab with `return "/auth/login"`:

| How it runs | `"/auth/login"` | `"auth/login"` |
| --- | --- | --- |
| From the IDE (classpath is the `target/classes` folder) | 200 | 200 |
| `java -jar` fat jar | **500** `TemplateInputException: Error resolving template [/auth/login]` | 200 |

The path `templates//auth/login.html` resolves in a folder but not inside a jar. Both variants of the bug only show up **after deployment**. Write tests that assert `view().name(...)` and add a CI smoke test that runs the real jar.
::::
## Exercises

### Exercise 1: A user admin area that follows the MVC path

Task: build `/admin/users` with a paginated list, an edit page (full name, phone, role, avatar) and a delete button. Requirements: resource-style URLs, redirect with a message after a successful POST, show the form again on errors, no deletion via GET, regular users are blocked. Write tests that prove it.

::::deep[Solution to exercise 1: controller, view and tests]
The controller (from the lab, trimmed):

```java
@Controller
@RequestMapping("/admin/users")
public class AdminUserController {
    private final UserRepository users; private final FileStorageService storage;
    public AdminUserController(UserRepository users, FileStorageService storage) { this.users = users; this.storage = storage; }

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

    private AppUser find(Long id) { return users.findById(id).orElseThrow(() -> new NotFoundException("user " + id)); }
}
```

The list view: the delete button is a POST form, Thymeleaf adds the `_csrf` input itself:

```html
<p th:text="${message}"></p>
<tr th:each="u : ${page.content}">
  <td th:text="${u.email}"></td>
  <td><form th:action="@{/admin/users/{id}/delete(id=${u.id})}" method="post"><button>Delete</button></form></td>
</tr>
```

Authorization for `/admin/**` lives in the `SecurityFilterChain`. `NotFoundException` is turned into a 404 page by the `@ControllerAdvice`.

MockMvc tests (run, part of the lab's 23 tests, all passing):

```java
@Test void deleteUserNeedsPostAndAdmin() throws Exception {
    mvc.perform(get("/admin/users/" + alice.getId() + "/delete").with(user(me(admin))))
       .andExpect(status().isMethodNotAllowed());                         // 405
    mvc.perform(post("/admin/users/" + alice.getId() + "/delete").with(user(me(admin))))
       .andExpect(status().isForbidden());                                // no CSRF token
    mvc.perform(post("/admin/users/" + alice.getId() + "/delete").with(user(me(admin))).with(csrf()))
       .andExpect(redirectedUrl("/admin/users"));
}

@Test void userCannotOpenAdmin() throws Exception {
    mvc.perform(get("/admin").with(user(me(alice)))).andExpect(status().isForbidden())
       .andExpect(forwardedUrl("/access-denied"));
}
```

What a senior would improve:

- Soft delete (a `deleted_at` column) or refuse to delete users with orders, instead of a `deleteById` that hits a foreign-key error.
- An admin can't demote or delete themselves; keep an audit log of who changed whose role.
- Call a `@Transactional` `UserAdminService` instead of the repository directly once the logic grows.
- Assert `view().name(...)` for every GET to catch wrong view names early.
::::

### Exercise 2: Diagnose

A Boot + JSP application works in the IDE. After (a) adding `@EnableWebMvc` the CSS disappears; (b) packaging a jar and deploying, every page returns 404; (c) enabling Spring Security, the login page redirects in a loop. Explain each failure and the fix.

::::deep[Solution to exercise 2]
(a) `@EnableWebMvc` disables `WebMvcAutoConfiguration`, losing the default resource handler for `static/`. Remove the annotation, keep `implements WebMvcConfigurer`.

(b) JSPs don't work in an executable jar: switch to `<packaging>war</packaging>`, or move to Thymeleaf.

(c) Security 6 also checks the forward to the JSP. The forward to `/WEB-INF/view/...` isn't `permitAll`, so it demands a login, and the login page itself needs a forward: a redirect loop. Add `dispatcherTypeMatchers(FORWARD, ERROR).permitAll()`, and drop the leading `/` from view names to avoid the `//` the firewall rejects.
::::

## Remember

- [ ] Draw the path filter → DispatcherServlet → HandlerMapping → HandlerAdapter → controller → ViewResolver → View.
- [ ] Know when to return a view name and when JSON; how `redirect:` differs from `forward:`.
- [ ] Redirect after POST; a flash attribute lives for exactly one redirect.
- [ ] Don't put `@EnableWebMvc` in a Boot application.
- [ ] JSP needs a war; new projects use Thymeleaf.
- [ ] Explain the `//` error with Spring Security 6 through the firewall and FORWARD checks.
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
