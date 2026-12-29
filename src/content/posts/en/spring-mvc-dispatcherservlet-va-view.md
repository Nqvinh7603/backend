---
title: "Spring MVC: the path of a request through DispatcherServlet, and when you still need views"
description: "One @EnableWebMvc added to tidy up the config, and after the deploy the admin page has lost its CSS. Following a request from the filters to JSON or HTML shows where 404, 405, 400 and 403 come from, and when rendering on the server is still a good choice."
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
Every request into Spring MVC goes through one place, the `DispatcherServlet`, and each stage on the way has its own error codes, so the code tells you roughly where things broke. Don't add `@EnableWebMvc` to a Spring Boot app: it switches off the ready-made configuration, including static files. For a small admin page, rendering HTML on the server with Thymeleaf is still less work than a separate frontend.
:::

::::sheet
### Controller, Model and View in Spring MVC
The controller takes the request and picks a view. The Model is the data handed to the view, separate from database tables. The View renders HTML from it.

| Part | Job |
| --- | --- |
| Controller | Read params, call service, pick view |
| Model | Name → value map for the view |
| View | Template that renders HTML |

### How a request passes through DispatcherServlet
Filters, including Spring Security, run before the request reaches the **DispatcherServlet**. The URL table is built once at startup, and each request only looks it up.

```mermaid
flowchart TD
  A["Filters, Spring Security"] --> B["DispatcherServlet"]
  B --> C["HandlerMapping: URL to handler"]
  C --> D["HandlerAdapter calls controller"]
  D --> E{"Return type?"}
  E -->|"view name"| F["ViewResolver, render HTML"]
  E -->|"@ResponseBody"| G["HttpMessageConverter to JSON"]
```

### @Controller vs @RestController
`@Controller` returns a view name so the server renders HTML. `@RestController` combines `@Controller` with `@ResponseBody`, so it writes objects as JSON.

```java
@GetMapping("/products")
String list(Pageable p, Model model) {
  model.addAttribute("page",
      service.search(p));
  return "products/list";  // view name
}
```

### Redirect, forward and Post/Redirect/Get
`forward:` stays inside the server, so the browser doesn't know. `redirect:` returns 302 and the browser sends a new GET. Redirecting after a successful POST is called **PRG**.

- F5 after PRG resends only the GET, not the form.
- When a form has errors, return the view with the input kept.
- A flash attribute survives exactly one redirect.
- Delete and edit through POST with a CSRF token, never a GET link.

### Thymeleaf, JSP and static files in Spring Boot
With Spring Boot, pick Thymeleaf, because it works in a jar and is preconfigured. JSP only works when packaged as a war. Boot serves files under `static/` for you.

| | Thymeleaf | JSP |
| --- | --- | --- |
| Packaging | jar or war | war only |
| Rendering | straight into the response | forward to the JSP servlet |
| Opened in a browser | valid HTML | all `<c:...>` tags |

### Remember
- `DispatcherServlet` receives every request and calls the right method.
- In Boot, just implement `WebMvcConfigurer` and skip `@EnableWebMvc`.
- View names never start with `/`.
- Since Security 6, forwards are authorized too, so permit `dispatcherTypeMatchers(FORWARD, ERROR)`.
### Interview points
- How do `redirect:` and `forward:` differ? → A redirect makes the browser send a new request, a forward stays inside the server.
- What does PRG solve? → F5 after a POST doesn't resubmit the form.
- Why avoid `@EnableWebMvc` in Boot? → It turns off MVC auto-configuration, so static files return 404.
### Common mistakes
- Naming a view `"/auth/login"`, which gets a JSP blocked for its `//` and gives Thymeleaf a 500 in a jar.
- Packaging JSPs in a jar, which works in the IDE and breaks once deployed.
- Mixing up the MVC Model with database entities.
::::

The PR adds a single line: `@EnableWebMvc` on `WebConfig`, with the note "to tidy up the CORS config". Tests are green and the review goes through. After the deploy, `GET /css/app.css` turns from 200 into 404 and the admin page is plain black text on white. The `spring.mvc.*` lines in the config file have stopped working too.

No test ever requested a static file, so nobody saw it coming. To understand how one annotation can do that, follow a request from the moment it enters the app.

## Request stages in Spring MVC and their error codes

```mermaid
flowchart LR
  R["Request"] --> F["Filter<br/>401 / 403"] --> D["DispatcherServlet"]
  D --> M["HandlerMapping<br/>404 / 405"]
  M --> A["Argument resolver<br/>400"]
  A --> C["Controller"]
  C --> J["JSON or view name"]
```

First come the filters, Spring Security among them. They run before Spring MVC knows about the request. Past the filters, the request reaches the `DispatcherServlet`, a single servlet that receives every path. It looks up which method should handle the URL (`HandlerMapping`), builds that method's arguments from the path, query and body, calls the controller, and turns the result into JSON or HTML.

The URL table is built once, at startup. If two methods declare the same path, the app doesn't start, so you find out right away instead of when someone calls it.

Each stage fails in its own way, so the status code tells you which file to open:

| Code | Stage | Usually |
| --- | --- | --- |
| 401, 403 | filters | not logged in, no permission, missing CSRF token |
| 404 | URL lookup | no such path |
| 405 | URL lookup | the path exists, the method is wrong |
| 400 | building arguments | broken JSON, wrong type, `@Valid` failed |
| 406, 415 | reading and writing the body | the client asked for or sent an unsupported type |
| 500 | controller and below | an exception nobody caught |

If you get a 403 and set a breakpoint in the controller, you can wait all day, because the request never got that far.

The same order tells you where shared work belongs. Logging and trace ids for every request go in a filter. Timing per endpoint goes in a `HandlerInterceptor`, because by the time it runs Spring has already picked the method.

## @EnableWebMvc turns off Spring Boot auto-configuration

Spring Boot sets up this whole chain for you: it serves the files in `static/`, reads `spring.mvc.*` and registers the JSON converters. That setup has a condition: if the app declares a complete MVC configuration of its own, Boot no longer applies its own. Adding `@EnableWebMvc` means the app declares everything itself. The annotation is meant for Spring without Boot.

When you need CORS, an interceptor or another static folder, let `WebConfig` implement `WebMvcConfigurer` and override only the method you need. Boot keeps doing the rest. After the fix, add a CI step that runs the real jar and requests `/css/app.css`.

## @RestController returns JSON, @Controller returns HTML

`@RestController` writes objects as JSON. `@Controller` returns a string, and that string is a view name: Spring adds the folder and the file extension, finds the template and renders HTML.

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
        return "redirect:/admin/users";            // 302 -> GET /admin/users
    }
}
// GET /admin/users/7/delete -> 405; POST without CSRF -> 403
```

The `delete` method has two habits worth keeping. Deletes go through POST, because a browser may prefetch a GET link and the CSRF token is only checked on requests that write. After deleting it redirects, so pressing F5 reloads the list and doesn't submit the form again. This pattern is called Post/Redirect/Get. When a form has errors, do the opposite: return the view with what the user typed, without a redirect.

If there is a mobile app, a partner calling in, or an interface with a lot of drag and drop, build a JSON API. For an internal page with a few tables and forms and a team of backend developers, I pick Thymeleaf. JSP only works when packaged as a war, and it renders through an internal forward that easily collides with Spring Security, as in Exercise 1. A new project has no reason to choose it.

## Exercises

### Exercise 1: A JSP login page keeps redirecting with Spring Security

A JSP app on Spring Security 6 or later has a login page that keeps redirecting. An AI changes the code to this and says "the login page is permitted now":

```java
@GetMapping("/login") String login() { return "/auth/login"; }

http.authorizeHttpRequests(a -> a
    .requestMatchers("/login", "/css/**").permitAll()
    .anyRequest().authenticated());
```

Does the login page open now? Find what is still wrong and fix it.

::::deep[Solution to Exercise 1]
Not yet. A JSP is rendered by an internal forward to `/WEB-INF/view/...`, and since Security 6 that forward is authorized too. The path doesn't match `/login`, so it falls into `anyRequest().authenticated()` and gets sent back to the login page.

```java
http.authorizeHttpRequests(a -> a
    .dispatcherTypeMatchers(DispatcherType.FORWARD, DispatcherType.ERROR).permitAll()
    .requestMatchers("/", "/login", "/css/**").permitAll()
    .anyRequest().authenticated());
```

With that fixed you meet the second bug, a 400. The view name `"/auth/login"` joined to the prefix `/WEB-INF/view/` gives a path containing `//`, and `StrictHttpFirewall` rejects it. Rename the view to `"auth/login"`.

Test with MockMvc: `get("/login")` expects `isOk()` and `forwardedUrl("/WEB-INF/view/auth/login.jsp")`. MockMvc doesn't run real JSPs, so you still need one request against the actual war.
::::

### Exercise 2: Thymeleaf or React for an internal admin page

You need an internal page to list orders and change their status, for 5 users. The team has 2 backend developers and nobody on frontend. An AI offers two options: (A) `@Controller` with Thymeleaf in the existing service, (B) a new React app calling a REST API. Which one do you pick, and what would change your mind?

::::deep[Solution to Exercise 2]
Pick A. One codebase, one deploy. Login uses a session cookie, Thymeleaf puts the CSRF token into the forms for you, and there is no CORS or token storage to worry about.

Move to B when a mobile app or a partner needs those same APIs, when the interface needs drag and drop or live updates, or when a frontend developer joins. The switch won't be too hard if the controllers only ever called services and held no business logic.
::::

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
