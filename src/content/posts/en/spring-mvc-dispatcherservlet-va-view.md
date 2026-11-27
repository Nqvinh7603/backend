---
title: "Spring MVC: the path of a request through DispatcherServlet, and when you still need views"
description: "Every request into Spring MVC passes the same point: filters, DispatcherServlet, HandlerMapping, HandlerAdapter, argument resolvers, then an HttpMessageConverter to JSON or a ViewResolver to HTML. Which step produces 404, 405, 400 and 403, why @EnableWebMvc turns off Boot's auto-configuration, when server-side rendering still fits (Thymeleaf, JSP, PRG), and the \"//\" trap with Spring Security, with experiments that were actually run."
date: 2026-11-18
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [spring-mvc, dispatcherservlet, thymeleaf, jsp, server-side-rendering]
---

> **Spring MVC end to end** series: **1. DispatcherServlet and views** · [2. Cart and checkout](/en/posts/gio-hang-va-dat-hang-spring) · [3. Pagination and dynamic filters](/en/posts/phan-trang-va-loc-dong-jpa-specification)

:::summary
```mermaid
flowchart LR
  R["Request"] --> F["Filters<br/>(Security)"] --> D["DispatcherServlet"]
  D --> M["HandlerMapping<br/>404 / 405"]
  M --> A["Argument resolvers<br/>400"]
  A --> C["Controller"]
  C --> J["JSON<br/>(@RestController)"]
  C --> V["HTML view<br/>(@Controller)"]
```

- Every request enters **DispatcherServlet**: `HandlerMapping` finds the handler, `HandlerAdapter` calls the controller, the result becomes JSON or HTML.
- The URL → method table is built **once at startup**; a duplicate mapping stops the app from starting.
- Know which step produces which error: filters 401/403, mapping 404/405, binding 400, converters 406/415.
- `@RestController` writes objects as JSON; `@Controller` returns a **view name**, needed only for server-rendered HTML.
- In Spring Boot **don't add `@EnableWebMvc`**: MVC auto-configuration switches off and static files return 404.

**Read on if:** you've hit a puzzling 404 or 405, or have to keep an old Thymeleaf/JSP admin area alive.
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

## 1. The real problem

A PR adds `@EnableWebMvc` to `WebConfig` "to keep the CORS setup tidy". Tests pass, review approves. After deploy, `GET /css/app.css` goes from 200 to 404, the admin pages lose their styles, and the `spring.mvc.*` properties stop working. No test checked a static file.

## 2. Why the request path matters

**Key idea:** every web framework has a **front controller**: one entry point that takes every request, looks up a route table, builds the arguments, calls the handler and turns the result into a response. A failure carries the status code of the step where it happened.

```mermaid
flowchart TD
  A["Request reaches Tomcat"] --> B["Filter chain: Security, CORS, logging"]
  B --> C["DispatcherServlet"]
  C --> D["HandlerMapping: URL + method to handler"]
  D --> E["Argument resolvers: path, query, body"]
  E --> G["Controller"]
  G --> H{"Return type"}
  H -->|"object"| I["HttpMessageConverter: JSON"]
  H -->|"view name"| K["ViewResolver: HTML"]
```

| Step | Fails when | Usual code |
| --- | --- | --- |
| Filter (Spring Security) | not logged in, not allowed, missing CSRF | 401, 403 |
| HandlerMapping | no route; route exists but wrong method | 404, 405 |
| Argument resolver | broken JSON, wrong parameter type, `@Valid` fails | 400 |
| Message converter | client asks for an unsupported type; sends an unreadable type | 406, 415 |
| Controller, service | uncaught exception | 500 (or a code from `@ControllerAdvice`) |

Same model elsewhere: Express has middleware then a router, Go has `http.ServeMux` with middleware wrapping handlers, ASP.NET Core has routing middleware. Spring builds its route table at startup, so a duplicate mapping shows up immediately rather than on a request.

## 3. Mental model

**Key idea:** put each concern on the right layer: work for every request in a filter, work that needs the chosen handler in an interceptor, turning exceptions into responses in `@ControllerAdvice`.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| `@RestController` + SPA or mobile | there's a mobile app, a highly interactive UI, many clients | a small internal admin area, one team |
| `@Controller` + Thymeleaf | admin pages, a small shop, SEO without a frontend team | APIs for mobile apps or partners |
| JSP | legacy projects packaged as a war | new projects, jar packaging |
| `implements WebMvcConfigurer` | adding CORS, interceptors, resource handlers, formatters | |
| `@EnableWebMvc` | plain Spring without Boot, configuring everything yourself | a Spring Boot application |
| Filter | logging, trace ids, authentication: every request, static files too | you need to know which controller handles it |
| `HandlerInterceptor` | you need the chosen handler (timing per endpoint) | replacing Spring Security |

## 4. In Java

**Key idea:** both controller styles share DispatcherServlet and differ only in the last step; to configure more, implement `WebMvcConfigurer`, don't turn on `@EnableWebMvc`.

```java
@RestController                                   // = @Controller + @ResponseBody
@RequestMapping("/api/products")
class ProductApi {
    @GetMapping
    Page<ProductDto> list(Pageable pageable) { return service.search(pageable); }   // object to JSON
}

@Controller
class ProductPage {
    @GetMapping("/products")
    String list(Pageable pageable, Model model) {
        model.addAttribute("page", service.search(pageable));
        return "products/list";                  // a view name, no leading "/"
    }
}

@Configuration                                    // NO @EnableWebMvc
class WebConfig implements WebMvcConfigurer {
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**").allowedOrigins("https://app.example.com");
    }
}
```

The experiments in this post ran on Spring Boot 3.5.9; the Spring Boot 4 and Spring Security 7 docs still describe the same mechanisms (`@EnableWebMvc` turns off auto-configuration, Security checks every dispatcher type). Other languages: NestJS has controllers + interceptors + exception filters; Go usually wires its own router and middleware; ASP.NET Core MVC has controllers, filters and Razor views.

::::deep[MVC in Spring: who does what]
The "Model" in Spring MVC is the data the controller hands to the view, not the database tables.

| Part | In the lab project | Job |
| --- | --- | --- |
| Controller | `ProductController`, `AdminUserController` | read parameters, call services, pick a view |
| Model | `Model` (a name → value map) | data for the view: `page`, `form`, `message` |
| View | `templates/products/list.html` | produce HTML from the model |
| Service, repository | `ProductService`, `ProductRepository` | business logic, queries (not part of MVC) |

Entities are the **domain** model; MVC's Model is data **for the view**. Rendering entities directly or binding forms straight onto entities is where lazy-loading errors and mass assignment come from.

MVC (Model, View, Controller) separates three jobs so each can change without dragging the others. Controllers are created and injected like any other bean; that mechanism is in [IoC and DI](/en/posts/ioc-va-dependency-injection).
::::

::::deep[The path of a request: each step and the strategies printed for real]
Filters (Spring Security included) run first; DispatcherServlet handles nothing itself, it coordinates "strategies", each a replaceable interface.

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

::::deep[@Controller or @RestController, SSR or SPA]
Same DispatcherServlet, different last step: `@Controller` returns a view name (server-side rendering, SSR); `@RestController` = `@Controller` + `@ResponseBody` and writes data (usually JSON).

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

- SSR: one deployment, fast first paint, security via session cookie + CSRF token in forms. The cost: every action reloads the page, the backend is hard to reuse for mobile.
- SPA: separate frontend and backend teams; SEO needs frontend-side SSR.
- Hybrids are fine: SSR pages plus a few JSON endpoints for AJAX (like an "add to cart" button).
- The traditional web model versus Web APIs is in [web and REST APIs](/en/posts/web-va-rest-api); REST design in [REST API design with Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot).
::::

::::deep[The Model, view names and ViewResolver]
The controller returns a logical name such as `"admin/users/list"`; the ViewResolver adds a prefix and suffix to find the file, so the controller doesn't know whether the view is Thymeleaf or JSP.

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

View names **don't start with `/`** and mirror the folder tree (`admin/users/edit` → `templates/admin/users/edit.html`); the "//" trap fold below shows why.

`Model`, `ModelMap` and `ModelAndView` differ only in how you write them; they all end up in one map, and a `Model` parameter is the tidiest. No hand-written `ViewResolver` bean is needed for JSP.
::::

::::deep[redirect:, forward: and PRG]
`forward:` hands over **inside the server**, the browser never knows; `redirect:` returns 302 so the **browser** sends a new GET. After a POST that changes data, always redirect: Post/Redirect/Get (PRG).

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

- Without PRG, F5 after placing an order resubmits the form and may create a second order. The server still has to reject duplicates ([part 2](/en/posts/gio-hang-va-dat-hang-spring)); PRG only removes the browser-side accident.
- The model only lives for one request, so it is lost on redirect. Flash (`RedirectAttributes.addFlashAttribute`): the next GET moves the value into the model and deletes it. `addAttribute` gives `?message=...` in the address bar. Flash attributes need a session, so they don't work for stateless APIs.
- GET must be safe: browsers prefetch links, crawlers follow them. Thymeleaf inserts the CSRF token into forms. The lab's test confirms it: GET returns 405, POST without the token returns 403, only POST with the token deletes.
::::

::::deep[Thymeleaf or JSP, and @EnableWebMvc]
With Spring Boot choose Thymeleaf: it runs inside a jar and is preconfigured; JSP only works with war packaging.

| | Thymeleaf | JSP + JSTL |
| --- | --- | --- |
| Location | `src/main/resources/templates/` | `src/main/webapp/WEB-INF/view/` |
| Packaging | jar or war | **war only** (or running from the IDE) |
| Libraries | `spring-boot-starter-thymeleaf` | `tomcat-embed-jasper`, JSTL API + implementation |
| Open the file in a browser | valid HTML (natural templates) | no, full of `<c:...>` tags |
| Rendering | straight into the response | a **forward** to the JSP servlet |

The last row is the root of the "//" trap: a JSP renders through an internal forward, which passes the filter chain again.

:::pitfall[JSP inside a standalone jar]{level=mid}
The IDE reads `src/main/webapp` directly so it works; in a jar JSPs don't, and the failure only shows on deployment. Use `<packaging>war</packaging>` or Thymeleaf.
:::

:::pitfall[Adding @EnableWebMvc to a Spring Boot application]{level=mid}
`@EnableWebMvc` makes `WebMvcAutoConfiguration` back off; on the lab `GET /css/app.css` went from **200 to 404**. Just implement `WebMvcConfigurer`.
:::

- The Boot docs list JSP as a limitation: with jar packaging the embedded container can't find a `webapp` folder inside the jar. A war still runs with `java -jar`, as in the experiment in the "//" trap fold. New projects: use Thymeleaf.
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

::::deep[Static files and WebMvcConfigurer]
Boot already serves every file in `classpath:/static/` at the URL root; for another location (such as uploads outside the jar), add a resource handler.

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

- Boot also serves `public/`, `resources/`, `META-INF/resources/`.
- Many tutorials keep CSS in `src/main/webapp/resources/`, so they have to declare a `/css/**` handler; put the files in `static/` and you don't.
- Bootstrap, jQuery: a CDN with `integrity`, or WebJars so Maven manages the version.
- Long caching: `spring.web.resources.cache.cachecontrol.max-age=365d` with `spring.web.resources.chain.strategy.content.enabled=true` (URLs carry a content hash).
::::

::::deep[The "//" trap with Spring Security 6 (and 7)]
The view name `"/auth/login"` + the prefix `/WEB-INF/view/` becomes `/WEB-INF/view//auth/login.jsp`; the forward passes through Security, and `StrictHttpFirewall` sees `//` and rejects it.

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

Permitting FORWARD is safe because only server code can create a forward; the original request was already checked on the first pass. The usual explanation "an extra slash, and it worked before Security" has the right symptom but misses the two halves above.

Experiment on the lab with `return "/auth/login"`:

| How it runs | `"/auth/login"` | `"auth/login"` |
| --- | --- | --- |
| From the IDE (classpath is the `target/classes` folder) | 200 | 200 |
| `java -jar` fat jar | **500** `TemplateInputException: Error resolving template [/auth/login]` | 200 |

The path `templates//auth/login.html` resolves in a folder but not inside a jar. Both variants of the bug only show up **after deployment**. Write tests that assert `view().name(...)` and add a CI smoke test that runs the real jar.
::::

::::deep[A user admin area that follows the MVC path (practice)]
Task: build `/admin/users` with a paginated list, an edit page (full name, phone, role, avatar) and a delete button. Requirements: resource-style URLs, redirect with a message after a successful POST, show the form again on errors, no deletion via GET, regular users are blocked. Write tests that prove it.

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

::::deep[References]
Checked November 2026:

- [Spring Boot: Spring MVC auto-configuration](https://docs.spring.io/spring-boot/reference/web/servlet.html): to keep Boot's setup, add a `WebMvcConfigurer` *without* `@EnableWebMvc`; `@EnableWebMvc` means taking complete control of MVC. Same page: "JSP Limitations", JSP works with war packaging on Tomcat and Jetty.
- [Spring Security: Authorize HttpServletRequests](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html): `AuthorizationFilter` runs on every dispatch (REQUEST, FORWARD, ERROR, INCLUDE); example `dispatcherTypeMatchers(DispatcherType.FORWARD, DispatcherType.ERROR).permitAll()`.
- [`StrictHttpFirewall`](https://docs.spring.io/spring-security/reference/api/java/org/springframework/security/web/firewall/StrictHttpFirewall.html): rejects `//` by default (including the encoded `%2F%2F`).
::::

## 5. Working with AI

**Key idea:** AI often copies configuration from old (pre-Boot) tutorials: it adds `@EnableWebMvc`, declares its own `InternalResourceViewResolver`, and writes view names with a leading `/`.

**Give to AI:** write controllers and DTOs following the repo's conventions, write MockMvc tests for each 400/404/405, translate JSP templates to Thymeleaf, list mappings via Actuator `/actuator/mappings`.

**Check in AI-written code:**

- [ ] No `@EnableWebMvc` in a Boot application: `grep -r EnableWebMvc src/`.
- [ ] No hand-declared `ViewResolver` bean when Boot already provides one; JSP only needs `spring.mvc.view.prefix` and `suffix`.
- [ ] View names don't start with `/`; there's a `view().name(...)` test.
- [ ] A data-changing POST ends with `redirect:`; deletes and edits never go through GET.
- [ ] Authentication lives in Spring Security, not in a home-made `HandlerInterceptor`.
- [ ] CI has a smoke test that runs the real jar (`java -jar`) and fetches a static file.

**Sample prompt:**

```text
Add an interceptor that times request handling per endpoint for Spring Boot 4 (Java 21).
Use WebMvcConfigurer.addInterceptors, DO NOT add @EnableWebMvc, DO NOT redeclare a ViewResolver.
Tag the metric with the handler's pattern (e.g. /api/orders/{id}), not the raw URL.
Write MockMvc tests: GET /api/orders/7 records the metric with tag /api/orders/{id}; GET /css/app.css still returns 200.
```

## 6. Exercises for the AI era

**Key idea:** practise judgement along the request path: review a configuration, pick a rendering style, diagnose failures after a deploy.

### Exercise 1: Review a "login page fix"

A JSP + Spring Security 6 app. The login page redirects in a loop; the AI changes it as below and writes: "login page is now permitted". Is it still broken, why, and how do you fix it?

```java
@GetMapping("/login") String login() { return "/auth/login"; }

http.authorizeHttpRequests(a -> a
    .requestMatchers("/login", "/css/**").permitAll()
    .anyRequest().authenticated());
```

::::deep[Solution to exercise 1]
Still broken. Security 6 also checks the **forward** to `/WEB-INF/view/...auth/login.jsp`; that forward doesn't match `/login`, falls into `anyRequest().authenticated()` and demands a login again: a loop. Add `dispatcherTypeMatchers(DispatcherType.FORWARD, DispatcherType.ERROR).permitAll()`.

Not enough on its own: the view name `"/auth/login"` joined with the prefix becomes `/WEB-INF/view//auth/login.jsp`, and `StrictHttpFirewall` rejects the `//` with a 400 (measured in the "//" trap fold). Change it to `"auth/login"`. Tests: MockMvc `get("/login")` expecting `status().isOk()` and `forwardedUrl("/WEB-INF/view/auth/login.jsp")`, plus a smoke test against the real war.
::::

### Exercise 2: Choose between two ways to build an admin area

You need an internal admin area for 5 operations staff: an order list and status edits. The team has 2 backend engineers and no frontend engineer. The AI offers two options: (A) `@Controller` + Thymeleaf in the existing service; (B) a new React SPA calling a REST API. Choose, give your reasons, and say what would change your choice.

::::deep[Solution to exercise 2]
Pick **A**: one codebase, one deploy, security through session cookies plus the CSRF token Thymeleaf inserts for you, no CORS or token storage. Remember PRG after POST and deleting via POST.

Switch to **B** when mobile apps or partners need the same API, the UI is highly interactive (drag and drop, realtime updates), or there's a dedicated frontend team. A hybrid works too: Thymeleaf for pages, a few JSON endpoints for AJAX buttons.
::::

### Exercise 3: Read an incident

A Boot + JSP application works in the IDE. After (a) adding `@EnableWebMvc` the CSS disappears; (b) packaging a jar and deploying, every page returns 404; (c) enabling Spring Security, the login page redirects in a loop. Explain each failure and the fix.

::::deep[Solution to exercise 3]
(a) `@EnableWebMvc` disables `WebMvcAutoConfiguration`, losing the default resource handler for `static/`. Remove the annotation, keep `implements WebMvcConfigurer`.

(b) JSPs don't work in an executable jar: switch to `<packaging>war</packaging>`, or move to Thymeleaf.

(c) Security 6 also checks the forward to the JSP. The forward to `/WEB-INF/view/...` isn't `permitAll`, so it demands a login, and the login page itself needs a forward: a redirect loop. Add `dispatcherTypeMatchers(FORWARD, ERROR).permitAll()`, and drop the leading `/` from view names to avoid the `//` the firewall rejects.
::::

## Remember

- [ ] Draw the path filter → DispatcherServlet → HandlerMapping → HandlerAdapter → controller → ViewResolver → View.
- [ ] Say which step produces 401/403, 404/405, 400 and 406/415.
- [ ] Know when to return a view name and when JSON; how `redirect:` differs from `forward:`.
- [ ] Redirect after POST; a flash attribute lives for exactly one redirect.
- [ ] Don't put `@EnableWebMvc` in a Boot application; JSP needs a war, new projects use Thymeleaf.
- [ ] Explain the `//` error with Spring Security through the firewall and FORWARD checks.
- [ ] Review AI-written MVC configuration: look for `@EnableWebMvc`, hand-declared `ViewResolver`s, view names with a leading `/`.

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
