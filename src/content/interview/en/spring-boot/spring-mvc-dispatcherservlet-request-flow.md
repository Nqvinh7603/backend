---
title: "Walk through the path of a request in Spring MVC via the DispatcherServlet?"
level: mid
access: pro
order: 350
subtopic: web-mvc
tags: [spring-mvc, dispatcherservlet, request-flow]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-controller-vs-restcontroller, servlet-filter-vs-handlerinterceptor, spring-restcontrolleradvice-exception-handling]
quiz:
  question: "You want to add an interceptor and a converter to a Spring Boot app. What goes wrong if you put `@EnableWebMvc` on a config class?"
  options:
    - "Nothing: that is the standard way to customize MVC"
    - "Interceptors start running before filters instead of after"
    - "Every controller switches to returning views instead of JSON"
    - "It turns off Boot's MVC auto-config; just implement `WebMvcConfigurer`"
  answer: 3
  why: "`@EnableWebMvc` imports manual MVC config, so `WebMvcAutoConfiguration` backs off and you lose defaults like static resources and converters. Implementing `WebMvcConfigurer` adds to them and keeps the defaults."
  wrong:
    - "That is the way in plain Spring MVC. In Boot, the standard way is to implement `WebMvcConfigurer` and keep the defaults."
    - "Filters always run before `DispatcherServlet` and interceptors inside it. This annotation does not change that order."
    - "A `@RestController` still writes to the body. What is lost is Boot's defaults, such as static resources and converter setup."
---

## Short answer

A request passes the **filter chain** to **`DispatcherServlet`**; it finds the controller via **`HandlerMapping`**, invokes it via **`HandlerAdapter`**, then writes JSON or renders a view. Exceptions go to **`@ControllerAdvice`**.

```mermaid
flowchart TD
  F["Filter chain"] --> D["DispatcherServlet"]
  D --> M["HandlerMapping<br/>controller + interceptors"]
  M --> A["HandlerAdapter<br/>bind args, call method"]
  A --> C["Message converter<br/>writes JSON"]
  A -->|"exception"| E["HandlerExceptionResolver<br/>@ControllerAdvice"]
```


**3 points to say:**

1. Filter → DispatcherServlet → HandlerMapping → Adapter.
2. Message converters read and write JSON.
3. Customize with `WebMvcConfigurer`, not `@EnableWebMvc`.

## 1. Step by step?

Like a switchboard: the receptionist (filter) checks first, the operator (`DispatcherServlet`) looks up the directory (`HandlerMapping`) and connects you to the right person (controller).

1. **Filter chain**: encoding, Spring Security, CORS.
2. **HandlerMapping**: matches URL and HTTP method to a controller.
3. **Interceptor `preHandle`**.
4. **HandlerAdapter**: builds arguments (`@PathVariable`, `@RequestBody`), runs `@Valid`, calls the method.
5. **Result**: `HttpMessageConverter` writes JSON, or a view is rendered.

## 2. A controller wants a custom argument?

```java
@Configuration
class WebConfig implements WebMvcConfigurer {
    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new CurrentUserArgumentResolver());   // controller receives CurrentUser
    }
}
```

## 3. Why not add `@EnableWebMvc`?

It **turns off Boot's MVC auto-configuration**: you lose Boot's Jackson setup, static resources, default converters. To customize, just implement `WebMvcConfigurer`.

## Follow-up questions

- **406 Not Acceptable?** No converter can produce the type the client asked for in `Accept`.
- **Does `/users/` still match `/users`?** No, since Spring Framework 6.
- **Trap:** "Spring Security is an interceptor." It's a filter, running before `DispatcherServlet`.
