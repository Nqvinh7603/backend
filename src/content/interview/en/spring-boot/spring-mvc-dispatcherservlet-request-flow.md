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

A request passes the filter chain and reaches `DispatcherServlet`. It finds the controller through `HandlerMapping`, calls the method through `HandlerAdapter`, then writes JSON or renders a view. Exceptions go to `@ControllerAdvice`.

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

## 1. The path of `GET /orders/42`

1. Filters run first, Spring Security among them. If the endpoint needs a login and the token is missing, the request stops here with a 401.
2. `DispatcherServlet` asks `HandlerMapping` which method matches `GET /orders/{id}` and which interceptors apply to it.
3. The interceptors' `preHandle` runs.
4. `HandlerAdapter` turns `42` into the `id` argument and calls the method. If there is a `@RequestBody`, the JSON is read and `@Valid` is checked in this step.
5. The method returns an object and an `HttpMessageConverter` writes it as JSON. If a controller returns a view name, Spring renders HTML instead.

## 2. Adding an argument resolver through `WebMvcConfigurer`

Step 4 can be extended. Register a resolver and controllers can declare a `CurrentUser` parameter directly, without repeating the code that gets the user from the token:

```java
@Configuration
class WebConfig implements WebMvcConfigurer {
    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new CurrentUserArgumentResolver());   // controller receives CurrentUser
    }
}
```

Interceptors and converters are added through the same interface.

## 3. `@EnableWebMvc` turns off Boot's MVC auto-config

Many guides for plain Spring MVC include this annotation. In a Boot app it makes `WebMvcAutoConfiguration` back off: files under `/static` return 404 and the JSON converter no longer follows your `spring.jackson.*` settings. If you only implement `WebMvcConfigurer`, your additions sit on top of Boot's defaults.

## Follow-up questions

- **When do you get 406 Not Acceptable?** When no converter can write the type the client asked for in `Accept`.
- **Does `/users/` still match `/users`?** No, since Spring Framework 6.
- **Trap:** Calling Spring Security an interceptor gets the order wrong. It is a filter that stops requests before `DispatcherServlet`, so a 401 from its default filters doesn't pass through `@ControllerAdvice`.
